---
title: "14 Call Parking"
slug: "/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking"
---

# 14 Call Parking

Call parking is a feature that allows callers to be put on hold in a communal parking spot so that any extensions can retrieve the call on a different phone or extension. Today, every PBX offers this feature to its users.

Typically, most PBXs implement the Call Parking feature by creating a dozen park spots, which are actually PBX extensions, and these spots are registered to the PBX. Users will need to subscribe to the park spots for the Dialog Event package and maintain the subscription by sending SUBSCRIBE messages periodically.

Once someone parks a call at a spot, subscribers who have subscribed to this spot will receive a NOTIFY message for the Dialog Event, and the BLF key will flash. Then the user can press the BLF key to retrieve the call.

This article includes the following topics:

* [PortSIP Call Parking Feature](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/portsip-call-parking-feature)
* [Using the Call Parking Feature](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-call-parking-feature)
* [Using Enhanced Call Park on Fanvil IP Phones](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-fanvil-ip-phones)
* [Using Enhanced Call Park on Yealink IP Phones](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-yealink-ip-phones)
* [Using Enhanced Call Park on GrandStream IP Phones](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-grandstream-ip-phones)
* [Using Enhanced Call Park on Snom IP Phones](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-snom-ip-phones)
* [Using Enhanced Call Park on Dinstar IP Phones](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-dinstar-ip-phones)
* [Using Enhanced Call Park on Htek IP Phones](/portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-htek-ip-phones)
