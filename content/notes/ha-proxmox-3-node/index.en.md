---
title: "Server Down, VMs Back Up: Proxmox High Availability on 3 Nodes"
slug: "proxmox-ha-3-nodes"
date: 2026-12-05T03:00:00+07:00
description: "A three-node Proxmox VE 9.3 cluster with Ceph and HA. When one server dies, its VMs restart on another node in about two minutes."
tags: ["linux", "proxmox", "ceph", "guide"]
cover: "cover.png"
---

With high availability (HA), Proxmox VE restarts a VM on another server when the server running it dies. The Proxmox documentation puts the usual time from the failure to the VM running again at about 2 minutes.

HA needs at least three nodes in one cluster and shared storage that every node can read. Here the shared storage is Ceph, which keeps copies of each VM disk on all three nodes. The commands are for Proxmox VE 9.3 with Ceph 20.2 (Tentacle).

## What you need

- Three servers running Proxmox VE 9.3, here pve1, pve2 and pve3. Install them with their final hostnames and IPs, since neither can change once the cluster exists. pve2 and pve3 must be empty, with no VMs or containers, because joining the cluster overwrites their configuration.
- One empty disk per node for Ceph, `/dev/sdb` in this example, connected through an HBA rather than a RAID controller. The Proxmox docs recommend at least 12 Ceph disks spread evenly, 4 per node for example. This example uses one per node to keep the commands short.
- CPUs from the same vendor on every node (all Intel or all AMD), so live migration works.
- A package repository. Without a subscription, go to Node → Updates → Repositories, add the No-Subscription repository and disable the enterprise one. The Proxmox docs don't recommend it for production servers.

The number three comes from quorum. A cluster only acts when more than half of its votes are present, so when one of three nodes dies, the other two can still move VMs. In a two-node cluster the surviving node holds only half the votes, so it needs a QDevice as a third vote.

## Set up the network

Corosync, the service that keeps the nodes talking, needs latency under 5 ms and is easily disturbed when its network carries heavy traffic. Ceph needs bandwidth instead, and its docs recommend at least 10 Gbps for Ceph alone. So this example uses three separate networks:

| Network         | Subnet         | Used for                          |
| --------------- | -------------- | --------------------------------- |
| Management + VM | 192.168.1.0/24 | web UI, SSH, VM traffic           |
| Cluster         | 10.10.10.0/24  | corosync, 1 Gbit is enough        |
| Ceph            | 10.10.20.0/24  | Ceph replication, 10 Gbit or more |

![Diagram of three nodes, pve1, pve2 and pve3, each with disk sda for Proxmox VE and sdb for Ceph, connected to the management network 192.168.1.0/24, the cluster network 10.10.10.0/24 and the Ceph network 10.10.20.0/24](topology-en.png "Each node is on all three networks, with addresses ending in .11, .12 and .13.")

The management network is set up during installation, on the `vmbr0` bridge. For the other two, go to Node → System → Network, select the network card, click Edit, fill in IPv4/CIDR (for example `10.10.10.11/24` on pve1), tick Autostart and click Apply Configuration. Then check that every node can ping the other two on all three subnets.

## Create the cluster

On pve1:

```bash
pvecm create ha-cluster --link0 10.10.10.11 --link1 192.168.1.11
```

`link0` is the cluster network. `link1` is a backup path over the management network, used only when `link0` is down. The cluster name can't be changed later, so pick one you'll keep.

On pve2:

```bash
pvecm add 192.168.1.11 --link0 10.10.10.12 --link1 192.168.1.12
```

`pvecm add` asks for pve1's root password and for confirmation of its certificate fingerprint. Repeat on pve3 with the .13 addresses, then check from any node:

```bash
pvecm status
```

The cluster is ready when the `Quorate` line says `Yes` and `Total votes` is 3.

## Install Ceph

Run this on all three nodes:

```bash
pveceph install --repository no-subscription
```

On pve1, write the initial config for the Ceph network, then create the first monitor. The first monitor also creates a manager:

```bash
pveceph init --network 10.10.20.0/24
pveceph mon create
```

On pve2 and pve3, add a monitor and a manager. With three monitors, Ceph keeps its quorum when one node dies:

```bash
pveceph mon create
pveceph mgr create
```

Then, on all three nodes, turn the empty disk into an OSD. Check its name with `lsblk` first, since everything on it will be erased. A disk that held ZFS or an old OSD needs `ceph-volume lvm zap /dev/sdb --destroy` first.

```bash
pveceph osd create /dev/sdb
```

Last, create the pool on pve1 and check the cluster:

```bash
pveceph pool create vm-pool --add_storages --pg_autoscale_mode on
ceph -s
```

The pool stores all data 3 times (size 3), one copy per node, and keeps serving reads and writes as long as 2 copies are available (min_size 2). Usable capacity is about a third of the total disk space. `--add_storages` registers the pool as storage `vm-pool` on every node, and `--pg_autoscale_mode on` lets Ceph manage the number of placement groups itself. In the `ceph -s` output, `HEALTH_OK` means healthy. If it says `HEALTH_WARN`, the lines below it name the cause.

![The Ceph → Status page in the Proxmox web UI: HEALTH_OK, 6 OSDs up and in, all placement groups active+clean, monitors and managers on pve1, pve2 and pve3](ceph-status.png "Ceph → Status, an example cluster with 6 OSDs from the Proxmox VE docs (GFDL 1.3).")

## Turn on HA for a VM

Create the VM on pve1 as usual, but put its disk on the `vm-pool` storage. A disk on `local-lvm` exists on one node only, so no other node could start the VM. An ISO on `local` storage is also on one node only, so once the OS is installed, set the VM's CD/DVD drive to Do not use any media. With a VM ID of 100:

```bash
ha-manager add vm:100
ha-manager status
```

`ha-manager add` puts VM 100 under HA and starts it if it isn't running. In the web UI, it's the Add button under Resources in Datacenter → HA. `ha-manager status` shows `quorum OK` and a line `service vm:100 (pve1, started)`.

Once the VM is under HA, the Stop button in the web UI and `qm stop 100` set its requested state to stopped. HA then leaves it off until you click Start.

![The Datacenter → HA page in the Proxmox web UI: quorum OK, fencing armed, master pve1, LRMs on pve1 and pve2 active, pve3 idle, then vm:100 started on pve1 and vm:101 started on pve2](ha-status.png "Datacenter → HA, an example from the Proxmox VE docs (GFDL 1.3).")

## When a node dies

![Diagram of four stages: pve1 dies and VM 100 goes down too; fence, waiting until pve1 is surely off; recovery, picking the node with the fewest active guests; started, VM 100 running on pve2. About 2 minutes in total](failover-en.png "The states vm:100 goes through in ha-manager status after pve1 dies.")

Say pve1 dies while running VM 100:

1. `fence`: pve2 and pve3 still hold 2 of 3 votes, so the cluster keeps quorum. HA waits until pve1 is surely off. A node that loses quorum while running HA VMs resets itself through its watchdog after 60 seconds.
2. `recovery`: HA picks a new node. In the default scheduling mode (basic), that's the node with the fewest active guests.
3. `started`: VM 100 starts on the new node, from the same disk in Ceph.

The VM boots from scratch, as after a power cut, because its RAM contents died with pve1. The fence step keeps the VM from running on two nodes at once. If pve1 had only lost its network and its VM was still writing to disk, a second copy on another node could corrupt that disk.

To test it, force pve1 off (pull the power cable, or power it off through IPMI) and watch from pve2:

```bash
watch ha-manager status
```

vm:100 goes from `fence` to `recovery`, then `started` on another node. Don't test with `shutdown` or `reboot`. Both are handled by the shutdown policy (see the next section), so neither behaves like a server that dies suddenly.

When pve1 comes back, VM 100 stays on its new node. To send it back to pve1, add a node affinity rule:

```bash
ha-manager rules add node-affinity ha-rule-vm100 --resources vm:100 --nodes pve1
```

With this rule, vm:100 prefers pve1 and moves back as soon as pve1 is online (the `failback` option, on by default). The rule isn't strict, so while pve1 is down the VM can still run elsewhere. Since Proxmox VE 9.0, rules like this replace HA groups.

## Maintenance without stopping VMs

Before updating pve2 or swapping its hardware, empty it first:

```bash
ha-manager crm-command node-maintenance enable pve2
```

Every HA VM on pve2 is live-migrated to another node. When you're done:

```bash
ha-manager crm-command node-maintenance disable pve2
```

The VMs that moved go back to pve2. Without maintenance mode, a `reboot` under the default shutdown policy (Conditional) freezes the node's HA VMs: they go down with the reboot and start again on the same node. To have VMs move away whenever a node shuts down or reboots, set the policy to Migrate under Datacenter → Options → HA Settings.

The web UI screenshots in this note come from the [Proxmox VE documentation](https://pve.proxmox.com/pve-docs/), © Proxmox Server Solutions GmbH, under the [GFDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), cropped and converted to black and white.
