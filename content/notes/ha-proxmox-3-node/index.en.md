---
title: "Server Down, VMs Back Up: Proxmox High Availability on 3 Nodes"
slug: "proxmox-ha-3-nodes"
date: 2026-12-05T03:00:00+07:00
description: "A three-node Proxmox VE 9.3 cluster with Ceph and HA. When one server dies, its VMs restart on another node in about two minutes."
tags: ["linux", "proxmox", "ceph", "guide"]
cover: "cover.png"
---

With high availability (HA), Proxmox VE restarts a VM on another node when the node running it dies. The Proxmox docs put that at about 2 minutes.

HA needs at least three nodes and storage that every node can read. With three nodes, when one dies, the other two still hold a majority of the votes (quorum) and may move VMs. The storage here is Ceph, and the commands are for Proxmox VE 9.3.

## Before you start

- Three Proxmox VE 9.3 nodes: pve1, pve2 and pve3. Their hostnames and IPs must be final, and pve2 and pve3 must be empty, with no VMs.
- One empty disk per node for Ceph, here `/dev/sdb`.
- Three networks: 192.168.1.0/24 for management and VMs, 10.10.10.0/24 for the cluster and 10.10.20.0/24 for Ceph. Corosync needs latency under 5 ms, and Ceph should get at least 10 Gbps of its own.

![Diagram of three nodes, pve1, pve2 and pve3, connected to the management network 192.168.1.0/24, the cluster network 10.10.10.0/24 and the Ceph network 10.10.20.0/24](topology-en.png "Node addresses end in .11, .12 and .13 on all three networks.")

Set the cluster and Ceph IPs under Node → System → Network, then click Apply Configuration.

## Create the cluster

On pve1:

```bash
pvecm create ha-cluster --link0 10.10.10.11 --link1 192.168.1.11
```

On pve2, then on pve3 with the .13 addresses:

```bash
pvecm add 192.168.1.11 --link0 10.10.10.12 --link1 192.168.1.12
```

`link1` is the backup path if the cluster network goes down. Check with `pvecm status`: the `Quorate` line should say `Yes`.

## Install Ceph

On pve1:

```bash
pveceph install --repository no-subscription
pveceph init --network 10.10.20.0/24
pveceph mon create
```

On pve2 and pve3:

```bash
pveceph install --repository no-subscription
pveceph mon create
pveceph mgr create
```

On all three nodes (check the disk name with `lsblk` first, since it gets wiped):

```bash
pveceph osd create /dev/sdb
```

Last, on pve1:

```bash
pveceph pool create vm-pool --add_storages --pg_autoscale_mode on
```

The pool keeps all data 3 times, one copy per node, and is added as storage `vm-pool` right away. Check with `ceph -s`: `HEALTH_OK` means healthy.

![The Ceph → Status page in the Proxmox web UI: HEALTH_OK, all OSDs up and in, monitors and managers on pve1, pve2 and pve3](ceph-status.png "Ceph → Status, an example from the Proxmox VE docs (GFDL 1.3).")

## Turn on HA

Create the VM with its disk on `vm-pool`, not `local-lvm`, which exists on one node only. Then put it under HA, VM 100 for example:

```bash
ha-manager add vm:100
```

You can see its state under Datacenter → HA or with `ha-manager status`.

![The Datacenter → HA page in the Proxmox web UI: quorum OK, fencing armed, then vm:100 started on pve1 and vm:101 started on pve2](ha-status.png "Datacenter → HA, an example from the Proxmox VE docs (GFDL 1.3).")

## When a node dies

![Diagram of four stages: pve1 dies; fence, waiting until pve1 is surely off; recovery, picking the node with the fewest active guests; started, VM 100 running on pve2. About 2 minutes in total](failover-en.png "The VM's states after pve1 dies.")

If pve1 dies, HA first waits until pve1 is surely off (`fence`). A node that loses quorum while running HA VMs resets itself through its watchdog after 60 seconds, so the VM can't run on two nodes at once. HA then picks the node with the fewest active guests (`recovery`) and starts the VM there from the same Ceph disk (`started`). The VM boots from scratch, as after a power cut.

To test it, force pve1 off (pull the power or use IPMI) while running `watch ha-manager status` on pve2.

## Maintenance

Before updating pve2 or swapping its hardware, live-migrate its VMs away:

```bash
ha-manager crm-command node-maintenance enable pve2
```

When you're done, run the same command with `disable` and the VMs move back to pve2.

Screenshots: [Proxmox VE documentation](https://pve.proxmox.com/pve-docs/), © Proxmox Server Solutions GmbH, [GFDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), cropped and converted to black and white.
