---
title: "Setting Up Proxmox VE High Availability with 3 Nodes and Ceph"
slug: "proxmox-ha-3-nodes"
date: 2026-12-05T03:00:00+07:00
description: "How to build a three-node Proxmox VE 9.3 cluster with Ceph and HA, so VMs start again on another node when a server goes down."
tags: ["linux", "proxmox", "ceph", "guide"]
cover: "cover.png"
---

When a Proxmox server goes down, the VMs running on it go down too. High availability (HA) starts those VMs again on another server in the cluster, usually within about 2 minutes according to the Proxmox documentation.

The example uses three Proxmox VE 9.3 servers, pve1, pve2 and pve3, with Ceph as shared storage. You need at least three nodes, because a cluster only takes over VMs while more than half of its nodes are up (quorum). With three nodes, one can die.

## What you need

- Proxmox VE 9.3 on all three servers. Set the hostname and IP during installation and keep them, because they can't change once the server is in a cluster.
- pve2 and pve3 empty, with no VMs or containers.
- One empty disk per server for Ceph, `/dev/sdb` here, connected through an HBA (not a RAID controller). The Proxmox docs recommend at least 12 Ceph disks, but one per server is enough for this example.
- Three network ports per server: management, cluster and Ceph.
- CPUs from one vendor on all servers, all Intel or all AMD, so live migration works.

## Set the repository and update

Without a subscription, the enterprise repository Proxmox ships with fails on `apt update`. On each server, go to Node → Updates → Repositories, disable the enterprise repositories, click Add and choose No-Subscription. Then update:

```bash
apt update
apt full-upgrade
```

Proxmox doesn't recommend the no-subscription repository for production servers.

## Set up the network

Corosync, which the nodes use to talk to each other, needs latency under 5 ms. Ceph needs bandwidth, at least 10 Gbps according to the Proxmox docs. So the networks are kept apart:

| Network         | Subnet         | Used for                   |
| --------------- | -------------- | -------------------------- |
| Management + VM | 192.168.1.0/24 | web UI, SSH, VM traffic    |
| Cluster         | 10.10.10.0/24  | corosync, 1 Gbit is enough |
| Ceph            | 10.10.20.0/24  | Ceph data, 10 Gbit or more |

![Diagram of three nodes, pve1, pve2 and pve3, each with disk sda for Proxmox VE and sdb for Ceph, connected to the management network 192.168.1.0/24, the cluster network 10.10.10.0/24 and the Ceph network 10.10.20.0/24](topology-en.png "Each node's addresses end in .11, .12 and .13 on all three networks.")

The management network is set up during installation, on the `vmbr0` bridge. For the cluster and Ceph networks, go to Node → System → Network, select the port (`eno2`, for example), click Edit, fill in IPv4/CIDR such as `10.10.10.11/24`, tick Autostart and click OK. Once both ports are set, click Apply Configuration. Do this on all three servers, then check with `ping` between the nodes.

## Create the cluster

On pve1:

```bash
pvecm create ha-cluster --link0 10.10.10.11 --link1 192.168.1.11
```

`link1` is a backup path over the management network for when the cluster network goes down. The cluster name can't be changed later.

On pve2, then on pve3 with the .13 addresses:

```bash
pvecm add 192.168.1.11 --link0 10.10.10.12 --link1 192.168.1.12
```

Enter pve1's root password and confirm its fingerprint. Then check with `pvecm status`: `Quorate` should say `Yes` and `Total votes` should be 3. In the web UI, this is under Datacenter → Cluster.

## Install Ceph

On all three nodes:

```bash
pveceph install --repository no-subscription
```

On pve1 (the first monitor also creates a manager):

```bash
pveceph init --network 10.10.20.0/24
pveceph mon create
```

On pve2 and pve3:

```bash
pveceph mon create
pveceph mgr create
```

On all three nodes, turn the empty disk into an OSD. Check its name with `lsblk` first, since it gets erased. A disk that held ZFS or an old OSD needs `ceph-volume lvm zap /dev/sdb --destroy` first.

```bash
pveceph osd create /dev/sdb
```

Last, on pve1:

```bash
pveceph pool create vm-pool --add_storages --pg_autoscale_mode on
ceph -s
```

The pool keeps all data three times, one copy per node, and stays usable while two copies are left. That leaves about a third of the total disk space usable. `--add_storages` adds the pool as storage `vm-pool` on every node. Ceph is healthy when `ceph -s` shows `HEALTH_OK`.

![The Ceph → Status page in the Proxmox web UI: HEALTH_OK, all OSDs up and in, monitors and managers on pve1, pve2 and pve3](ceph-status.png "Ceph → Status in the web UI, an example from the Proxmox VE docs (GFDL 1.3).")

## Create a VM on Ceph storage

When you create the VM, pick the `vm-pool` storage on the Disks tab. A disk on `local-lvm` exists on one node only, so the VM couldn't start anywhere else. After the OS is installed, empty the CD/DVD drive too (Do not use any media), since an ISO on `local` storage is also on one node only.

## Turn on HA

Say the VM has ID 100 and runs on pve1:

```bash
ha-manager add vm:100
ha-manager status
```

The status should show `quorum OK` and `service vm:100 (pve1, started)`. In the web UI, add the VM under Datacenter → HA with the Add button in the Resources section.

![The Datacenter → HA page in the Proxmox web UI: quorum OK, fencing armed, master pve1, then vm:100 started on pve1 and vm:101 started on pve2](ha-status.png "Datacenter → HA in the web UI, an example from the Proxmox VE docs (GFDL 1.3).")

Before testing failover, try a live migration to pve2:

```bash
ha-manager migrate vm:100 pve2
```

If the VM moves without stopping, the shared storage works. Move it back to pve1 with the same command.

## Test failover

![Diagram of four stages: pve1 dies and VM 100 goes down too; fence, waiting until pve1 is surely off; recovery, picking the node with the fewest active guests; started, VM 100 running on pve2. About 2 minutes in total](failover-en.png "The stages vm:100 goes through after pve1 dies.")

Force pve1 off, by pulling its power cable or powering it off through IPMI, and watch from pve2:

```bash
watch ha-manager status
```

vm:100 goes through three stages:

1. `fence`: the cluster waits until pve1 is surely off. A node that loses quorum while running HA VMs resets itself through its watchdog after 60 seconds, so the VM never runs on two nodes at once.
2. `recovery`: the cluster picks the node with the fewest active guests.
3. `started`: the VM starts on that node from the same Ceph disk. It boots from scratch, as after a power cut.

Don't test with `shutdown` or `reboot`, because they don't behave like a server that dies suddenly.

When pve1 comes back, the VM stays on its new node. To have it move back to pve1 automatically, add a node affinity rule (these replace HA groups since Proxmox VE 9):

```bash
ha-manager rules add node-affinity ha-rule-vm100 --resources vm:100 --nodes pve1
```

The rule isn't strict, so when pve1 is down the VM can still move to another node.

## Maintenance without stopping VMs

Before updating or swapping hardware on pve2, turn on maintenance mode. All HA VMs on pve2 are live-migrated to other nodes:

```bash
ha-manager crm-command node-maintenance enable pve2
```

When you're done, turn it off and the VMs go back to pve2:

```bash
ha-manager crm-command node-maintenance disable pve2
```

Without maintenance mode, the HA VMs on a rebooting node go down and start again on the same node. To have VMs moved away first, set the shutdown policy to Migrate under Datacenter → Options → HA Settings.

Web UI screenshots are from the [Proxmox VE documentation](https://pve.proxmox.com/pve-docs/), © Proxmox Server Solutions GmbH, under the [GFDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), cropped and converted to black and white.
