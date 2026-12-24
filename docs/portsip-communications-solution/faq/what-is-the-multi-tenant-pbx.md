---
title: "What is the Multi-Tenant PBX?"
slug: "/portsip-communications-solution/faq/what-is-the-multi-tenant-pbx"
description: "See how a multi-tenant PBX keeps customer extensions separate with SIP domains. Create two PortSIP tenants and test the same extension number in each."
---

# What is the Multi-Tenant PBX?

A **multi-tenant PBX** lets a service provider run a separate phone system for each customer on one shared installation. Each customer, or tenant, has its own users, extensions, office hours, and call routing rules.

## Can two customers use the same extension number?

Yes. For example, two companies can both assign extension 101 to reception. PortSIP PBX uses the SIP domain to distinguish `sip:101@north.example` from `sip:101@south.example`.

To test this on a [cloud PBX](/portsip-communications-solution/cloud-pbx-phone-system-for-service-providers), [create two tenants](/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management) with different SIP domains. [Add extension 101](/portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/configure-extension-users) to each and register a phone in each tenant. Dial 101 from another extension in the first tenant, then repeat the test from the second tenant. Only the receptionist in the calling tenant should receive each call.

### Multi-Tenant Architecture Overview

A **multi-tenant architecture** uses a single instance of a software application to serve multiple customers, referred to as _tenants_. In this model, tenants share common system components—such as security mechanisms, business logic, and resource management—while remaining **logically isolated** from one another. This isolation ensures that each tenant’s data, configuration, and operational settings remain private and secure.

***

### Key Benefits of Multi-Tenant Architecture

Multi-tenant architecture offers several advantages over traditional single-tenant or siloed deployments:

* **Cost efficiency**\
  By sharing infrastructure and core services, cloud vendors can deliver services to many customers at a significantly lower cost than maintaining dedicated environments for each tenant.
* **Rapid deployment and global scalability**\
  Multi-tenant cloud environments are typically faster to deploy and easier to scale across regions, enabling service providers to expand globally with minimal operational overhead.
* **Reduced IT complexity**\
  Centralized management and shared system components reduce ongoing maintenance and support requirements, resulting in lower operational costs.
* **Simplified integration**\
  Multi-tenant platforms are well suited for integration with external systems through **application programming interfaces (APIs)**, making it easier to connect with CRM, billing, analytics, and other business applications.

***

### Importance for Cloud PBX Service Providers

For **Cloud PBX service providers and Managed Service Providers (MSPs)**, a true multi-tenant architecture is not optional—it is **essential**. It enables providers to host and manage PBX services for multiple customers efficiently, while maintaining strict tenant isolation, predictable performance, and scalable operations.

Without multi-tenancy, providers would be forced to deploy and manage separate PBX instances per customer, dramatically increasing cost, complexity, and time to market.

***

### PortSIP PBX Multi-Tenant Design

PortSIP PBX is a **native cloud-based, multi-tenant solution** designed from the ground up to support service providers, enterprises, and MSPs.

Key advantages include:

* **Elastic scalability**, allowing tenants to grow without service disruption
* **Flexible pricing models**, well suited for subscription-based cloud services
* **Rapid innovation**, with new features delivered consistently across all tenants

With PortSIP PBX, both large enterprises and small businesses benefit from:

* **High availability and superior uptime**
* **Resilient site connectivity**, ensuring continuity of service even during network or site outages

This architecture delivers the best of both worlds: the efficiency of shared infrastructure and the reliability, security, and isolation required for mission-critical business communications.
