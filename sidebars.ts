import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

// Ordered by the reviewed source manifest. The homepage and Scalar own their routes.
const sidebars: SidebarsConfig = {
  "pbxGuideSidebar": [
    {
      "type": "category",
      "label": "PortSIP PBX Administration Guide",
      "link": {
        "type": "doc",
        "id": "portsip-communications-solution/portsip-pbx-administration-guide"
      },
      "collapsed": true,
      "items": [
        "portsip-communications-solution/portsip-pbx-administration-guide/overview",
        {
          "type": "category",
          "label": "Summary of Changes",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/summary-of-changes"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/summary-of-changes/v22.x-release-notes",
            "portsip-communications-solution/portsip-pbx-administration-guide/summary-of-changes/v16.x-release-notes"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/prepare-the-aws-environment-for-deployment",
        {
          "type": "category",
          "label": "1 Installation of the PortSIP PBX",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx"
          },
          "collapsed": true,
          "items": [
            {
              "type": "category",
              "label": "Installation of PortSIP PBX v22.x",
              "link": {
                "type": "doc",
                "id": "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x"
              },
              "collapsed": true,
              "items": [
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-portsip-pbx",
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service",
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-data-flow-service",
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/managing-portsip-docker-instances",
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/upgrade-to-the-latest-version-within-v22.x",
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/upgrade-v16.x-to-the-latest-v22.x"
              ]
            },
            {
              "type": "category",
              "label": "Installation of PortSIP PBX v16.x",
              "link": {
                "type": "doc",
                "id": "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v16"
              },
              "collapsed": true,
              "items": [
                "portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v16/upgrade-portsip-pbx-to-v16.x"
              ]
            }
          ]
        },
        {
          "type": "category",
          "label": "2 PortSIP PBX Management",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/2-portsip-pbx-management"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/2-portsip-pbx-management/administrator-management"
          ]
        },
        {
          "type": "category",
          "label": "3 Tenant Management",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/managing-tenants",
            "portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/tenant-feature-management",
            "portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/password-and-sign-in-security"
          ]
        },
        {
          "type": "category",
          "label": "4 Phone Device Management",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/managing-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/auto-provisioning-security",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/configuring-private-rps-account",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/pin-verification-for-ip-phone-auto-provisioning",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/verifying-the-provisioning-pin-for-dect-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/custom-ip-phone-template",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/bulk-importing-users-and-auto-provisioning-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/zero-touch-provisioning-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-phone-using-rps",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-phone-using-pnp",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/pnp-auto-provisioning-ip-phone-multicast-debug",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-phone-using-dhcp-option-66",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-phone-using-tftp",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provisioning-cisco-79xx-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-fanvil-dect-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-yealink-dect-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-snom-dect-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provision-gigaset-dect-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/provisioning-avaya-j-series-using-dhcp-option-242",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/configuring-an-avaya-j-series-phone",
            "portsip-communications-solution/portsip-pbx-administration-guide/4-phone-device-management/configuring-grandstream-htxxx"
          ]
        },
        {
          "type": "category",
          "label": "5 User Management",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/configure-extension-users",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/configure-call-forwarding-rules",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/selective-call-rejection-and-call-acceptance",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/how-to-configure-the-endpoints",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/app-template",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/user-groups",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/dnd-and-automatic-callback",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/speed-dial-8",
            "portsip-communications-solution/portsip-pbx-administration-guide/5-user-management/speed-dial-100"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/6-transport-management",
        {
          "type": "category",
          "label": "7 Trunk Management",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/7-trunk-management"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/7-trunk-management/configuring-sip-trunk",
            "portsip-communications-solution/portsip-pbx-administration-guide/7-trunk-management/handle-outbound-calls-through-sip-trunk",
            "portsip-communications-solution/portsip-pbx-administration-guide/7-trunk-management/pbx-and-sip-trunk-using-portsip-sbc"
          ]
        },
        {
          "type": "category",
          "label": "8 Call Route Management",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/8-call-route-management"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/8-call-route-management/configuring-inbound-rule",
            "portsip-communications-solution/portsip-pbx-administration-guide/8-call-route-management/configuring-outbound-rule",
            "portsip-communications-solution/portsip-pbx-administration-guide/8-call-route-management/last-call-routing",
            "portsip-communications-solution/portsip-pbx-administration-guide/8-call-route-management/configuring-inter-tenant-call-routing"
          ]
        },
        {
          "type": "category",
          "label": "9 Configuring PortSIP SBC",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/9-configuring-portsip-sbc"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/9-configuring-portsip-sbc/summary-of-changes",
            "portsip-communications-solution/portsip-pbx-administration-guide/9-configuring-portsip-sbc/portsip-sbc-topology",
            "portsip-communications-solution/portsip-pbx-administration-guide/9-configuring-portsip-sbc/installation-portsip-sbc-v11.x",
            "portsip-communications-solution/portsip-pbx-administration-guide/9-configuring-portsip-sbc/configuring-sbc-for-webrtc",
            "portsip-communications-solution/portsip-pbx-administration-guide/9-configuring-portsip-sbc/upgrade-to-the-latest-sbc-release"
          ]
        },
        {
          "type": "category",
          "label": "10 Configuring SBC for MS Teams",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/10-configuring-sbc-for-ms-teams"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/10-configuring-sbc-for-ms-teams/architecture",
            "portsip-communications-solution/portsip-pbx-administration-guide/10-configuring-sbc-for-ms-teams/configuring-microsoft-teams",
            "portsip-communications-solution/portsip-pbx-administration-guide/10-configuring-sbc-for-ms-teams/configuring-sbc-and-pbx",
            "portsip-communications-solution/portsip-pbx-administration-guide/10-configuring-sbc-for-ms-teams/configure-an-sbc-for-multiple-tenants"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/11-deploy-the-sbc-cluster",
        {
          "type": "category",
          "label": "12 Configuring Virtual Receptionist",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/12-configuring-virtual-receptionist"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/12-configuring-virtual-receptionist/managing-virtual-receptionist",
            "portsip-communications-solution/portsip-pbx-administration-guide/12-configuring-virtual-receptionist/visual-ivr-editor-guide",
            "portsip-communications-solution/portsip-pbx-administration-guide/12-configuring-virtual-receptionist/direct-inward-system-access-disa"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/13-configuring-ring-group",
        {
          "type": "category",
          "label": "14 Call Parking",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/portsip-call-parking-feature",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-call-parking-feature",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-fanvil-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-yealink-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-snom-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-grandstream-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-dinstar-ip-phones",
            "portsip-communications-solution/portsip-pbx-administration-guide/14-call-parking/using-enhanced-call-park-on-htek-ip-phones"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/15-shared-voicemail",
        {
          "type": "category",
          "label": "16 Call Queue",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue/configuring-call-queue",
            "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue/configuring-queue-callback-and-queue-exit",
            "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue/agent-states-and-work-modes",
            "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue/skills-based-routing",
            "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue/live-wallboards",
            "portsip-communications-solution/portsip-pbx-administration-guide/16-call-queue/silent-monitoring"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/17-roles-and-permissions",
        "portsip-communications-solution/portsip-pbx-administration-guide/18-e164-number-processing",
        "portsip-communications-solution/portsip-pbx-administration-guide/19-billing",
        {
          "type": "category",
          "label": "20 CDR and Call Recordings",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history",
            "portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr",
            "portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/push-cdr",
            "portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-recordings"
          ]
        },
        {
          "type": "category",
          "label": "21 Call Reports",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/21-call-reports"
          },
          "collapsed": true,
          "items": [
            {
              "type": "category",
              "label": "Call Reports",
              "link": {
                "type": "doc",
                "id": "portsip-communications-solution/portsip-pbx-administration-guide/21-call-reports/call-reports"
              },
              "collapsed": true,
              "items": [
                "portsip-communications-solution/portsip-pbx-administration-guide/21-call-reports/call-reports/speed-of-accept-report",
                "portsip-communications-solution/portsip-pbx-administration-guide/21-call-reports/call-reports/abandon-delay-report"
              ]
            },
            "portsip-communications-solution/portsip-pbx-administration-guide/21-call-reports/call-reports-legacy"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/22-dealers",
        "portsip-communications-solution/portsip-pbx-administration-guide/23-feature-access-codes",
        "portsip-communications-solution/portsip-pbx-administration-guide/24-call-pickup",
        {
          "type": "category",
          "label": "25 Meetings",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/25-meetings"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/25-meetings/joining-a-meeting-with-the-invite-link"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/26-hot-desking",
        {
          "type": "category",
          "label": "27 STIR/SHAKEN",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/27-stir-shaken"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/27-stir-shaken/configuring-stir-shaken"
          ]
        },
        {
          "type": "category",
          "label": "28 Digital Engagement Channels",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/28-digital-engagement-channels"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/28-digital-engagement-channels/sms-channel",
            "portsip-communications-solution/portsip-pbx-administration-guide/28-digital-engagement-channels/whatsapp-channel",
            "portsip-communications-solution/portsip-pbx-administration-guide/28-digital-engagement-channels/whatsapp-message-templates",
            "portsip-communications-solution/portsip-pbx-administration-guide/28-digital-engagement-channels/manage-sms-whatsapp-message-conversations"
          ]
        },
        {
          "type": "category",
          "label": "29 Integrations",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/29-integrations"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/29-integrations/microsoft-365-integration",
            "portsip-communications-solution/portsip-pbx-administration-guide/29-integrations/google-workspace-integration",
            {
              "type": "category",
              "label": "SAML and OpenID Connect Integration",
              "link": {
                "type": "doc",
                "id": "portsip-communications-solution/portsip-pbx-administration-guide/29-integrations/saml-and-openid-connect-integration"
              },
              "collapsed": true,
              "items": [
                "portsip-communications-solution/portsip-pbx-administration-guide/29-integrations/saml-and-openid-connect-integration/shibboleth-integration",
                "portsip-communications-solution/portsip-pbx-administration-guide/29-integrations/saml-and-openid-connect-integration/keycloak-integration"
              ]
            }
          ]
        },
        {
          "type": "category",
          "label": "30 Office Hours and Holiday Schedule",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/30-office-hours-and-holiday-schedule"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/30-office-hours-and-holiday-schedule/configuring-office-hours-and-holiday-schedule",
            "portsip-communications-solution/portsip-pbx-administration-guide/30-office-hours-and-holiday-schedule/routing-calls-based-on-office-hours-and-holidays"
          ]
        },
        {
          "type": "category",
          "label": "31 Configuring Email Notifications",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/31-configuring-email-notifications"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/31-configuring-email-notifications/configure-system-email-notifications",
            "portsip-communications-solution/portsip-pbx-administration-guide/31-configuring-email-notifications/configure-tenant-email-notificationis",
            "portsip-communications-solution/portsip-pbx-administration-guide/31-configuring-email-notifications/customizing-email-templates",
            "portsip-communications-solution/portsip-pbx-administration-guide/31-configuring-email-notifications/supported-template-variable-parameters"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/32-night-mode",
        {
          "type": "category",
          "label": "33 CRM Integrations",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/33-crm-integrations"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/33-crm-integrations/zoho-crm",
            "portsip-communications-solution/portsip-pbx-administration-guide/33-crm-integrations/hubspot-crm",
            "portsip-communications-solution/portsip-pbx-administration-guide/33-crm-integrations/odoo-crm",
            "portsip-communications-solution/portsip-pbx-administration-guide/33-crm-integrations/salesforce-crm"
          ]
        },
        {
          "type": "category",
          "label": "34 AI Transcription",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/34-ai-transcription"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/34-ai-transcription/configuring-deepgram-ai",
            "portsip-communications-solution/portsip-pbx-administration-guide/34-ai-transcription/configuring-openai",
            "portsip-communications-solution/portsip-pbx-administration-guide/34-ai-transcription/configuring-aws-ai",
            "portsip-communications-solution/portsip-pbx-administration-guide/34-ai-transcription/configuring-azure-ai"
          ]
        },
        {
          "type": "category",
          "label": "35 Call Recording",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/portsip-pbx-administration-guide/35-call-recording"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/portsip-pbx-administration-guide/35-call-recording/user-group-recording-access"
          ]
        },
        "portsip-communications-solution/portsip-pbx-administration-guide/36-executive-assistant",
        "portsip-communications-solution/portsip-pbx-administration-guide/37-voicemail"
      ]
    },
    "portsip-communications-solution/cloud-pbx-phone-system-for-service-providers",
    "portsip-communications-solution/the-advantages-of-portsip-pbx-vs.-other-pbxs",
    {
      "type": "category",
      "label": "PBX Cluster (v22.x)",
      "link": {
        "type": "doc",
        "id": "portsip-communications-solution/pbx-cluster-v22"
      },
      "collapsed": true,
      "items": [
        "portsip-communications-solution/pbx-cluster-v22/topology",
        "portsip-communications-solution/pbx-cluster-v22/preparing-cluster-servers",
        "portsip-communications-solution/pbx-cluster-v22/configuring-cluster-servers",
        "portsip-communications-solution/pbx-cluster-v22/managing-cluster"
      ]
    },
    {
      "type": "category",
      "label": "High Availability (v22.x)",
      "link": {
        "type": "doc",
        "id": "portsip-communications-solution/high-availability-v22.x"
      },
      "collapsed": true,
      "items": [
        {
          "type": "category",
          "label": "High Availability and Scalability On-Premise",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/portsip-pbx-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/high-availability-installations-on-ubuntu",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/upgrading-high-availability-installation",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/scaling-servers-on-premise-for-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/scaling-sbc-on-premise-for-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/scaling-im-server-on-premise-for-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-premise/scaling-data-flow-server-on-premise-for-high-availability"
          ]
        },
        {
          "type": "category",
          "label": "High Availability and Scalability on AWS",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/portsip-pbx-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/high-availability-installations-on-aws",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/upgrading-high-availability-installation",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/increase-size-of-ebs-volume",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/scaling-servers-on-aws-for-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/scaling-sbc-on-aws-for-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/scaling-im-server-on-aws-for-high-availability",
            "portsip-communications-solution/high-availability-v22.x/high-availability-and-scalability-on-aws/scaling-data-flow-server-on-aws-for-high-availability"
          ]
        }
      ]
    },
    {
      "type": "category",
      "label": "Tutorials",
      "link": {
        "type": "doc",
        "id": "portsip-communications-solution/tutorials/README"
      },
      "collapsed": true,
      "items": [
        "portsip-communications-solution/tutorials/storing-into-aws-s3",
        "portsip-communications-solution/tutorials/storing-into-azure-blob-storage",
        "portsip-communications-solution/tutorials/migrate-multiple-data-flow-instances-to-one-server",
        "portsip-communications-solution/tutorials/exporting-editing-and-importing-inbound-rules",
        {
          "type": "category",
          "label": "Backup and Restore: An Essential Guide",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/tutorials/backup-and-restore"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/tutorials/backup-and-restore/backup-and-restore-portsip-pbx",
            "portsip-communications-solution/tutorials/backup-and-restore/backup-and-restore-portsip-sbc",
            "portsip-communications-solution/tutorials/backup-and-restore/backup-and-restore-im-server",
            "portsip-communications-solution/tutorials/backup-and-restore/backup-and-restore-data-flow-server"
          ]
        },
        {
          "type": "category",
          "label": "Certificates for TLS/HTTPS/WebRTC",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/tutorials/certificates-for-tls-https-webrtc"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/tutorials/certificates-for-tls-https-webrtc/using-a-free-lets-encrypt-certificate",
            "portsip-communications-solution/tutorials/certificates-for-tls-https-webrtc/preparing-tls-certificates",
            "portsip-communications-solution/tutorials/certificates-for-tls-https-webrtc/update-certificates"
          ]
        },
        "portsip-communications-solution/tutorials/sip-header-manipulation",
        "portsip-communications-solution/tutorials/portsip-security-feature",
        "portsip-communications-solution/tutorials/rebranding-portsip-pbx-sbc",
        "portsip-communications-solution/tutorials/debug-sip-message",
        "portsip-communications-solution/tutorials/system-service-extension-numbers"
      ]
    },
    "portsip-communications-solution/virtual-agent-of-ai-contact-center",
    "portsip-communications-solution/scale-profit-own-7-critical-keys-to-unlocking-white-label-ucaas-success-with-portsip",
    "portsip-communications-solution/simplifying-unified-communications-with-webrtc-and-sip",
    "portsip-communications-solution/cpaas-vs.-ucaas-whats-the-difference-and-how-to-choose",
    "portsip-communications-solution/what-is-cpaas-communications-platform-as-a-service-explained",
    "portsip-communications-solution/ucaas-is-unified-communications-as-a-service",
    "portsip-communications-solution/understanding-cpaas-what-it-is-and-what-it-requires",
    "portsip-communications-solution/softphone",
    "portsip-communications-solution/ccaas"
  ],
  "sipTrunksSidebar": [
    {
      "type": "category",
      "label": "Configuring SIP Trunks",
      "link": {
        "type": "doc",
        "id": "portsip-communications-solution/configuring-sip-trunks"
      },
      "collapsed": true,
      "items": [
        {
          "type": "category",
          "label": "Twilio SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/README"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/purchase-a-did-on-the-twilio",
            "portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/configuring-twilio-register-based-trunk",
            "portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/configuring-twilio-interconnect-trunk",
            "portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/twilio-sip-trunk/twilio-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Telnyx SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/telnyx-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/telnyx-sip-trunk/purchase-a-did-on-telnyx-platform",
            "portsip-communications-solution/configuring-sip-trunks/telnyx-sip-trunk/configuring-telnyx-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/telnyx-sip-trunk/configuring-telnyx-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/telnyx-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/telnyx-sip-trunk/telnyx-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "VoIP.ms SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/voip.ms-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/voip.ms-sip-trunk/purchase-a-did-on-voip.ms",
            "portsip-communications-solution/configuring-sip-trunks/voip.ms-sip-trunk/configuring-voip.ms-register-based-trunk",
            "portsip-communications-solution/configuring-sip-trunks/voip.ms-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/voip.ms-sip-trunk/voip.ms-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Voxtelesys SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/voxtelesys-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/voxtelesys-sip-trunk/purchase-a-did-on-questblue-platform",
            "portsip-communications-solution/configuring-sip-trunks/voxtelesys-sip-trunk/configuring-questblue-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/voxtelesys-sip-trunk/configuring-questblue-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/voxtelesys-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/voxtelesys-sip-trunk/voxtelesys-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Wavix SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/wavix-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/wavix-sip-trunk/purchase-a-did-on-wavix-platform",
            "portsip-communications-solution/configuring-sip-trunks/wavix-sip-trunk/configuring-wavix-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/wavix-sip-trunk/configuring-wavix-digest-trunk",
            "portsip-communications-solution/configuring-sip-trunks/wavix-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/wavix-sip-trunk/wavix-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Vonage SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/vonage-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/vonage-sip-trunk/purchase-a-did-on-vonage-platform",
            "portsip-communications-solution/configuring-sip-trunks/vonage-sip-trunk/configuring-vonage-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/vonage-sip-trunk/configuring-vonage-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/vonage-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/vonage-sip-trunk/vonage-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "QuestBlue SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/questblue-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/questblue-sip-trunk/purchase-a-did-on-questblue-platform",
            "portsip-communications-solution/configuring-sip-trunks/questblue-sip-trunk/configuring-questblue-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/questblue-sip-trunk/configuring-questblue-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/questblue-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/questblue-sip-trunk/questblue-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Sinch SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/sinch-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/sinch-sip-trunk/purchase-a-did-on-telnyx-platform",
            "portsip-communications-solution/configuring-sip-trunks/sinch-sip-trunk/configuring-sinch-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/sinch-sip-trunk/configuring-sinch-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/sinch-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/sinch-sip-trunk/sinch-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "VoIP Innovations SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/voip-innovations-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/voip-innovations-sip-trunk/purchase-a-did-on-voip-innovations-platform",
            "portsip-communications-solution/configuring-sip-trunks/voip-innovations-sip-trunk/configuring-voip-innovations-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/voip-innovations-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/voip-innovations-sip-trunk/voip-innovations-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Bandwidth SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/bandwidth-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/bandwidth-sip-trunk/purchase-a-did-on-bandwidth-platform",
            "portsip-communications-solution/configuring-sip-trunks/bandwidth-sip-trunk/configuring-bandwidth-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/bandwidth-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/bandwidth-sip-trunk/bandwidth-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "Flowroute SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/flowroute-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/flowroute-sip-trunk/purchase-a-did-on-flowroute-platform",
            "portsip-communications-solution/configuring-sip-trunks/flowroute-sip-trunk/configuring-flowroute-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/flowroute-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/flowroute-sip-trunk/flowroute-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "SIPTRUNK SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/siptrunk-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/siptrunk-sip-trunk/purchase-a-did-on-siptrunk-platform",
            "portsip-communications-solution/configuring-sip-trunks/siptrunk-sip-trunk/configuring-siptrunk-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/siptrunk-sip-trunk/configuring-siptrunk-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/siptrunk-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/siptrunk-sip-trunk/siptrunk-sms-integration"
          ]
        },
        {
          "type": "category",
          "label": "CM.COM SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/cm.com-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/cm.com-sip-trunk/purchase-a-did-on-cm.com-platform",
            "portsip-communications-solution/configuring-sip-trunks/cm.com-sip-trunk/configuring-cm.com-ip-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/cm.com-sip-trunk/configuring-cm.com-register-authentication-trunk",
            "portsip-communications-solution/configuring-sip-trunks/cm.com-sip-trunk/configuring-outbound-and-inbound-calls",
            "portsip-communications-solution/configuring-sip-trunks/cm.com-sip-trunk/cm.com-sms-integration"
          ]
        },
        "portsip-communications-solution/configuring-sip-trunks/gamma-sip-trunk",
        "portsip-communications-solution/configuring-sip-trunks/aire-networks-sip-trunk",
        "portsip-communications-solution/configuring-sip-trunks/smsglobal-trunk",
        {
          "type": "category",
          "label": "VoiceMeUp SIP Trunk",
          "link": {
            "type": "doc",
            "id": "portsip-communications-solution/configuring-sip-trunks/voicemeup-sip-trunk"
          },
          "collapsed": true,
          "items": [
            "portsip-communications-solution/configuring-sip-trunks/voicemeup-sip-trunk/configuring-voicemeup-trunk",
            "portsip-communications-solution/configuring-sip-trunks/voicemeup-sip-trunk/voicemeup-sms-integration"
          ]
        }
      ]
    }
  ],
  "faqSidebar": [
    {
      "type": "category",
      "label": "FAQ",
      "link": {
        "type": "doc",
        "id": "portsip-communications-solution/faq"
      },
      "collapsed": true,
      "items": [
        "portsip-communications-solution/faq/troubleshooting-call-issues",
        "portsip-communications-solution/faq/troubleshooting-phone-auto-provisioning-issues",
        "portsip-communications-solution/faq/configuring-the-automatic-vacuum-schedule",
        "portsip-communications-solution/faq/adjusting-open-file-limits-for-portsip-pbx",
        "portsip-communications-solution/faq/how-to-activate-license-key",
        "portsip-communications-solution/faq/what-file-format-is-required-for-portsip-pbx-prompt",
        "portsip-communications-solution/faq/what-is-the-multi-tenant-pbx",
        "portsip-communications-solution/faq/is-the-portsip-pbx-built-on-asterisk-freeswitch",
        "portsip-communications-solution/faq/what-is-the-sbc",
        "portsip-communications-solution/faq/what-is-the-pbx-features-benefits",
        "portsip-communications-solution/faq/what-is-direct-inward-dialing-did",
        "portsip-communications-solution/faq/what-is-the-did-pool",
        "portsip-communications-solution/faq/w-to-configure-the-push-registration-validity-period-for-inactive-apps",
        "portsip-communications-solution/faq/what-are-ip-phones-work-with-portsip-pbx",
        "portsip-communications-solution/faq/hardware-specifications-for-portsip",
        "portsip-communications-solution/faq/how-to-adjust-the-rest-api-rate-limit",
        "portsip-communications-solution/faq/sip-status-code-of-response",
        "portsip-communications-solution/faq/what-is-sip-alg-and-why-you-need-to-disable-it",
        "portsip-communications-solution/faq/essential-factors-for-choosing-a-could-pbx-solution",
        "portsip-communications-solution/faq/migrate-from-legacy-fcm-apis-to-http-v1-for-android-push-notifications",
        "portsip-communications-solution/faq/portsip-sdk-license-agreement",
        "portsip-communications-solution/faq/portsip-software-end-user-license-agreement"
      ]
    }
  ],
  "appsSidebar": [
    "apps-guides/summary-of-changes",
    {
      "type": "category",
      "label": "PortSIP ONE Desktop App",
      "link": {
        "type": "doc",
        "id": "apps-guides/portsip-one-app/portsip-one-desktop-app"
      },
      "collapsed": true,
      "items": [
        "apps-guides/portsip-one-desktop-app/sign-in-to-pbx",
        "apps-guides/portsip-one-desktop-app/calls-messages-and-voicemails",
        "apps-guides/portsip-one-desktop-app/customize-your-caller-id",
        "apps-guides/portsip-one-desktop-app/sms-and-whatsapp-messaging",
        "apps-guides/portsip-one-desktop-app/crm-integrations",
        "apps-guides/portsip-one-desktop-app/ai-transcription",
        "apps-guides/portsip-one-desktop-app/click-to-call",
        "apps-guides/portsip-one-desktop-app/calling-from-another-device",
        "apps-guides/portsip-one-desktop-app/screen-pop",
        "apps-guides/portsip-one-desktop-app/change-your-call-queue-status"
      ]
    },
    {
      "type": "category",
      "label": "PortSIP ONE Mobile App",
      "link": {
        "type": "doc",
        "id": "apps-guides/portsip-one-mobile-app"
      },
      "collapsed": true,
      "items": [
        "apps-guides/portsip-one-mobile-app/sign-in-to-pbx",
        "apps-guides/portsip-one-mobile-app/calls-messages-and-voicemails",
        "apps-guides/portsip-one-mobile-app/customize-your-caller-id",
        "apps-guides/portsip-one-mobile-app/sms-and-whatsapp-messaging",
        "apps-guides/portsip-one-mobile-app/change-your-call-queue-status"
      ]
    },
    "apps-guides/portsip-one-for-microsoft-teams",
    "apps-guides/portsip-softphone"
  ],
  "developersSidebar": [
    "development-portsip/getting-started",
    {
      "type": "category",
      "label": "Calling APIs",
      "link": {
        "type": "doc",
        "id": "development-portsip/calling-apis"
      },
      "collapsed": true,
      "items": [
        "development-portsip/calling-apis/user-manual-for-windows",
        "development-portsip/calling-apis/user-manual-for-ios",
        "development-portsip/calling-apis/user-manual-for-android",
        "development-portsip/calling-apis/user-manual-for-macos"
      ]
    },
    {
      "type": "category",
      "label": "REST APIs",
      "link": {
        "type": "doc",
        "id": "development-portsip/rest-apis/README"
      },
      "collapsed": true,
      "items": [
        "development-portsip/rest-apis/summary-of-changes",
        {
          "type": "link",
          "label": "Version 22.9.2",
          "href": "/development-portsip/rest-apis/version-22.9.2"
        },
        {
          "type": "link",
          "label": "Version 22.9",
          "href": "/development-portsip/rest-apis/version-22.9"
        },
        {
          "type": "link",
          "label": "Version 22.8",
          "href": "/development-portsip/rest-apis/version-22.8"
        },
        {
          "type": "link",
          "label": "Version 22.6",
          "href": "/development-portsip/rest-apis/version-22.6"
        },
        {
          "type": "link",
          "label": "Version 22.5",
          "href": "/development-portsip/rest-apis/version-22.5"
        },
        {
          "type": "link",
          "label": "Version 22.3",
          "href": "/development-portsip/rest-apis/version-22.3"
        },
        {
          "type": "link",
          "label": "Version 22.2",
          "href": "/development-portsip/rest-apis/version-22.2"
        },
        "development-portsip/rest-apis/authentication",
        "development-portsip/rest-apis/accessing-cdrs-and-recordings"
      ]
    },
    "development-portsip/call-control-api",
    {
      "type": "category",
      "label": "Messaging APIs",
      "link": {
        "type": "doc",
        "id": "development-portsip/messaging-apis"
      },
      "collapsed": true,
      "items": [
        "development-portsip/messaging-apis/protocol",
        "development-portsip/messaging-apis/api-examples"
      ]
    },
    {
      "type": "category",
      "label": "WSI: Pub/Sub",
      "link": {
        "type": "doc",
        "id": "development-portsip/going-real-time-with-portsip-pbx-pub-sub"
      },
      "collapsed": true,
      "items": [
        "development-portsip/going-real-time-with-portsip-pbx-pub-sub/version-22.9",
        "development-portsip/going-real-time-with-portsip-pbx-pub-sub/version-22.3",
        "development-portsip/going-real-time-with-portsip-pbx-pub-sub/version-22.2"
      ]
    },
    {
      "type": "category",
      "label": "Webhook Events",
      "link": {
        "type": "doc",
        "id": "development-portsip/webhook-notifications"
      },
      "collapsed": true,
      "items": [
        "development-portsip/webhook-notifications/registering-a-webhook",
        "development-portsip/webhook-notifications/receiving-events-via-a-webhook",
        "development-portsip/webhook-notifications/event-reference"
      ]
    },
    {
      "type": "category",
      "label": "Mobile Push Notifications",
      "link": {
        "type": "doc",
        "id": "development-portsip/mobile-push-notifications"
      },
      "collapsed": true,
      "items": [
        "development-portsip/mobile-push-notifications/how-do-push-notifications-work-with-portsip-pbx",
        "development-portsip/mobile-push-notifications/implement-the-push-notifications-in-native-ios-app-with-portsip-pbx",
        "development-portsip/mobile-push-notifications/implement-push-notifications-in-android-app-with-portsip-pbx"
      ]
    }
  ],
  "v16Sidebar": [
    "v16.x-maintenance-mode/overview",
    {
      "type": "category",
      "label": "PBX Cluster(v16.x)",
      "link": {
        "type": "doc",
        "id": "v16.x-maintenance-mode/pbx-cluster"
      },
      "collapsed": true,
      "items": [
        "v16.x-maintenance-mode/pbx-cluster/topology",
        "v16.x-maintenance-mode/pbx-cluster/preparing-cluster-servers",
        "v16.x-maintenance-mode/pbx-cluster/configuring-cluster-servers",
        "v16.x-maintenance-mode/pbx-cluster/managing-cluster",
        "v16.x-maintenance-mode/pbx-cluster/configuring-cluster-servers-for-portsip-pbx-ha"
      ]
    },
    {
      "type": "category",
      "label": "High Availability (v16.x)",
      "link": {
        "type": "doc",
        "id": "v16.x-maintenance-mode/high-availability-v16.x"
      },
      "collapsed": true,
      "items": [
        {
          "type": "category",
          "label": "High Availability for On-Premise",
          "link": {
            "type": "doc",
            "id": "v16.x-maintenance-mode/high-availability-v16.x/high-availability-for-on-premise"
          },
          "collapsed": true,
          "items": [
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-for-on-premise/portsip-pbx-high-availability",
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-for-on-premise/high-availability-installations-on-ubuntu",
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-for-on-premise/upgrading-high-availability-installation"
          ]
        },
        {
          "type": "category",
          "label": "High Availability and Scalability on AWS",
          "link": {
            "type": "doc",
            "id": "v16.x-maintenance-mode/high-availability-v16.x/high-availability-and-scalability-on-aws"
          },
          "collapsed": true,
          "items": [
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-and-scalability-on-aws/portsip-pbx-high-availability",
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-and-scalability-on-aws/high-availability-installations-on-aws",
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-and-scalability-on-aws/upgrading-high-availability-installations",
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-and-scalability-on-aws/increase-size-of-ebs-volume",
            "v16.x-maintenance-mode/high-availability-v16.x/high-availability-and-scalability-on-aws/scaling-servers-on-aws-for-ha"
          ]
        }
      ]
    }
  ],
  "v12Sidebar": [
    "pbx_v12/portsip-pbx-high-availability",
    {
      "type": "category",
      "label": "High Availability",
      "link": {
        "type": "doc",
        "id": "pbx_v12/portsip-uc-high-availability"
      },
      "collapsed": true,
      "items": [
        "pbx_v12/portsip-uc-high-availability/portsip-pbx-high-availability",
        "pbx_v12/portsip-uc-high-availability/ucaas-high-availability",
        "pbx_v12/portsip-uc-high-availability/deploy-the-portsip-pbx-ha-on-aws",
        "pbx_v12/portsip-uc-high-availability/deploy-portsip-pbx-ha-for-centos",
        "pbx_v12/portsip-uc-high-availability/deploy-portsip-pbx-ha-for-ubuntu",
        "pbx_v12/portsip-uc-high-availability/migrate-the-ha-data"
      ]
    },
    {
      "type": "category",
      "label": "Push Notifications",
      "link": {
        "type": "doc",
        "id": "pbx_v12/push-notifications"
      },
      "collapsed": true,
      "items": [
        "pbx_v12/push-notifications/how-do-push-notifications-work-with-portsip-pbx",
        "pbx_v12/push-notifications/implement-the-push-notifications-in-xamarin-ios-app-with-portsip-pbx-12.x",
        "pbx_v12/push-notifications/implement-the-push-notifications-in-native-ios-app-with-portsip-pbx-12.x",
        "pbx_v12/push-notifications/implement-push-notifications-in-android-app-with-portsip-pbx-12.x",
        "pbx_v12/push-notifications/implement-push-notifications-in-xamarin-android-app-with-portsip-pbx-12.x"
      ]
    },
    {
      "type": "category",
      "label": "Tutorials",
      "link": {
        "type": "doc",
        "id": "pbx_v12/tutorials"
      },
      "collapsed": true,
      "items": [
        "pbx_v12/tutorials/call-control-api",
        "pbx_v12/tutorials/debug-sip-message",
        "pbx_v12/tutorials/setup-ssl-certificates",
        "pbx_v12/tutorials/going-real-time-with-portsip-pbx-pub-sub",
        "pbx_v12/tutorials/upgrade-portsip-pbx-for-offline",
        "pbx_v12/tutorials/portsip-pbx-architecture",
        "pbx_v12/tutorials/portsip-pbx-features",
        "pbx_v12/tutorials/portsip-security-feature",
        "pbx_v12/tutorials/hardware-specifications-for-portsip",
        "pbx_v12/tutorials/setup-portsip-pbx-linux",
        "pbx_v12/tutorials/upgrade-portsip-pbx",
        "pbx_v12/tutorials/upgrade-portsip-pbx-v12.x-to-the-v12.8.7",
        "pbx_v12/tutorials/add-extended-media-server",
        "pbx_v12/tutorials/store-the-recording-files-to-aws-s3",
        "pbx_v12/tutorials/configure-notifications-for-kubernetes",
        "pbx_v12/tutorials/rebranding-portsip-pbx"
      ]
    }
  ]
};

export default sidebars;
