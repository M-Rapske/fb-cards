<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/dark_logo.png">
    <img src="images/logo.png" alt="FB Cards" width="420">
  </picture>
</p>

<p align="center">
  <a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Default-41BDF5.svg" alt="HACS"></a>
  <a href="https://github.com/M-Rapske/fb-cards/releases"><img src="https://img.shields.io/github/v/release/M-Rapske/fb-cards" alt="Release"></a>
  <a href="https://github.com/M-Rapske/fb-cards/actions/workflows/validate.yml"><img src="https://github.com/M-Rapske/fb-cards/actions/workflows/validate.yml/badge.svg" alt="Validate"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT"></a>
</p>

[Deutsch](https://github.com/M-Rapske/fb-cards/blob/main/README.de.md) · **English**

# FB Cards

Eleven dashboard cards for the Home Assistant integration [FRITZ!Box Tools](https://www.home-assistant.io/integrations/fritz/). They show which device is connected where, find poor connections and help you clean up.

> Private project, not affiliated with FRITZ! GmbH (formerly AVM). FRITZ!, FRITZ!Box and FRITZ!OS are trademarks of their owner.

![Overview](images/en/overview.png)

![Connections](images/en/connections.png)

![IP addresses](images/en/ip-addresses.png)

<p align="center"><img src="images/en/devices.png" alt="Device management" width="340"> <img src="images/en/history.png" alt="Connection history of a device" width="340"></p>

All images show made-up sample data.

## Installation with HACS

[![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=M-Rapske&repository=fb-cards&category=plugin)

1. Open **HACS** and search for **FB Cards**.
2. Open the entry and select **Download**.
3. Reload the page.

Not in the search results yet? Reload the HACS data, or add `https://github.com/M-Rapske/fb-cards` under **HACS → ⋮ → Custom repositories** with type **Dashboard**.

If HACS does not register the resource itself, add it under **Settings → Dashboards → ⋮ → Resources** as a **JavaScript module**:

```text
/hacsfiles/fb-cards/fb-cards.js
```

### Without HACS

Copy `dist/fb-cards.js` to `/config/www/` and add `/local/fb-cards.js` as a **JavaScript module**. If you switch to HACS later, remove that entry. Otherwise the old version may stay active.

## Requirements

- Home Assistant 2025.1 or newer
- The **FRITZ!Box Tools** integration with network device tracking enabled
- For access points: mesh information from the FRITZ!Box, so leave the old discovery method switched off in the integration's options
- For signal strength and line values: enable the matching sensors. You can do this in one go in the “Device management” card under “Clean up”.

## Features

- **Overview:** state of the whole network and things worth a look
- **Internet, traffic and line:** status, throughput, daily volume, plan comparison, noise margin and reconnects
- **Connections:** which device is connected where, by access point or network
- **Analysis and activity:** poor connections with causes and tips, online history and new devices
- **Devices and IP addresses:** manufacturers, unclear devices, clean-up, static, dynamic and free addresses
- **Control and system:** Wi-Fi, guest access with QR code, internet access, ports, call diversions, firmware and restart
- All entities are detected automatically
- Visual editor
- English, German, Dutch, French, Italian, Spanish and Polish, following the language of your Home Assistant profile. Other languages see English.

## Configuration

### Ready-made dashboard

Paste the content of [`dashboards/fritzbox-dashboard.en.yaml`](dashboards/fritzbox-dashboard.en.yaml) into the raw configuration editor of an empty dashboard.

### Cards

| Type | Content | Options |
| --- | --- | --- |
| `custom:fritz-overview-card` | State of the whole network, things worth a look | `signal_ok`, `signal_weak`, `short_drop`, `ignore`, `vendor_lookup` |
| `custom:fritz-internet-card` | Status, throughput, IP addresses, reconnect | `hide_ip` |
| `custom:fritz-traffic-card` | History, daily volume, projection | `hours` |
| `custom:fritz-line-card` | Plan comparison, noise margin, attenuation, reconnects | `tariff_down`, `tariff_up` |
| `custom:fritz-connections-card` | Connection tree by access point or network | `group_by`, `signal_ok`, `signal_weak`, `vendor_lookup` |
| `custom:fritz-analysis-card` | Diagnosis with causes and tips | `hours`, `signal_ok`, `signal_weak`, `short_drop`, `ignore`, `vendor_lookup` |
| `custom:fritz-activity-card` | Online history, new devices, events | `ignore`, `vendor_lookup` |
| `custom:fritz-devices-card` | Manufacturers, unclear devices, clean-up | `vendor_lookup` |
| `custom:fritz-ip-card` | Address map with static, dynamic and free addresses, DHCP range | `dhcp_start`, `dhcp_end`, `reserved`, `vendor_lookup` |
| `custom:fritz-control-card` | Wi-Fi with details, guest QR code and password, internet access, ports, call diversions, call a number | `sections` |
| `custom:fritz-system-card` | Firmware, temperature, restart | – |

**Save space:** Tap a title to collapse a section or the whole card. In “Connections” this also works for every access point. The browser remembers the state, so every device keeps its own.

All options are optional and available in the visual editor. Every card also accepts `title` and `box` (device ID, if you have set up more than one FRITZ!Box).

| Option | Meaning | Default |
| --- | --- | --- |
| `signal_ok` | Signal counts as good from this value (dBm) | `-67` |
| `signal_weak` | Signal counts as weak below this value (dBm) | `-75` |
| `short_drop` | Offline periods shorter than this many minutes count as dropouts | `30` |
| `ignore` | List of `device_tracker` entities to leave out | – |
| `hours` | Time range when opened: `"1"`, `"6"`, `"24"`, `"168"` (traffic) or `"24"`, `"72"`, `"168"` (analysis) | `"6"` / `"24"` |
| `group_by` | `ap` (access point) or `net` (network) | `ap` |
| `tariff_down`, `tariff_up` | Subscribed speed in Mbit/s | – |
| `hide_ip` | Show the public IP address only after a tap | `false` |
| `sections` | Selection of `wifi`, `guest`, `access`, `ports`, `calls`, `dial` | all |
| `dhcp_start`, `dhcp_end` | DHCP range, last number of the IP address | adjustable in the card, otherwise `20`, `200` |
| `reserved` | More assigned addresses, e.g. `"6": Network switch` | – |
| `vendor_lookup` | Load the manufacturer list from the internet | `true` |

```yaml
type: custom:fritz-line-card
tariff_down: 250
tariff_up: 40
```

## Good to know

### Privacy

The cards run in your browser and only read data from Home Assistant. There is one exception: to recognise manufacturers, the browser downloads the public list [`oui-data`](https://github.com/silverwind/oui-data) (about 4 MB, BSD licence) from `cdn.jsdelivr.net`, once and again whenever an unknown MAC prefix appears. MAC addresses are not transmitted, matching happens locally.

- To switch it off, set `vendor_lookup: false` on every card that uses manufacturers: overview, connections, analysis, activity, device management and IP addresses.
- Without internet access, store the list as `/config/www/oui.json`. It takes precedence.

### What the cards store

The last known IP address and access point of each device, static IPs you entered and the DHCP range are kept in your Home Assistant user profile (`frontend.user_data`), so they apply per user. The marks “Known” and “Static IP” are labels in Home Assistant.

### What the cards change

Switching, restarting, renaming, disabling and deleting only happen when you tap. Switching off, restarting, calling, changing the password and bulk actions need a second tap to confirm. Cleaning up and renaming require administrator rights.

As long as the FRITZ!Box lists a device, it also exists for the integration. Remove it for good in the FRITZ!Box under **Home Network → Network**.

### Limitations

- The integration does not provide the DHCP range or addresses permanently assigned in the FRITZ!Box. You can enter both in the “IP addresses” card, static IPs also as a list.
- The FRITZ!Box sometimes reports offline devices without an IP. Once a device has been online, the card remembers its last address. “Free” means that Home Assistant knows no device with this address.
- The address map shows networks with 254 addresses (subnet mask 255.255.255.0).
- Wi-Fi band, channel, LAN port and how repeaters are linked only appear if the integration offers the action `fritz.get_mesh_info` (included in the development version of Home Assistant 2027.1). Without administrator rights it has to be allowed in the integration's options.
- The integration only provides port forwarding for the device Home Assistant runs on.
- Access point changes are sampled from the history. Times are approximate, very short changes may be missing.
- History only goes back as far as the Home Assistant recorder, normally 10 days.
- The thresholds for signal, noise margin and attenuation are guide values.

## Preview without Home Assistant

`demo/index.html` shows all cards with made-up data directly in the browser.

## Translations

All texts are in the `MSG` table in `dist/fb-cards.js`. German is the original and English is maintained alongside it. The other languages were translated with AI assistance. Corrections are welcome.

## License

[MIT](LICENSE)
