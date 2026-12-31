# Vietnam administrative unit catalog

`vietnam-administrative-units.json` powers the dependent province and commune/ward selectors on the CRM raw intake form. It stores display names and codes only; the app persists the selected names in the existing `city` and `district` fields for compatibility with saved CRM records.

Source: [HuyChuong/vietnam-administrative-units](https://github.com/HuyChuong/vietnam-administrative-units), whose data is compiled from [Địa Chỉ Việt's open data](https://diachiviet.com/du-lieu-mo/). The upstream dataset is CC BY 4.0 and lists legal documents through 20 September 2026; this reduced catalog was generated from its `data/tinh.json` and `data/xa.json` files on 31 December 2026. The upstream `NOTICE` and `LICENSE` are included next to the catalog.

The Ministry of Finance's public administrative-unit lookup lists 34 provincial units and 3,321 commune-level units and cites Resolution 388/NQ-UBTVQH16 (4 August 2026) as the latest resolution in its source note, accessed 31 December 2026: [official lookup](https://ioc.mof.gov.vn/congkhai/tra-cuu/don-vi-hanh-chinh).

The selector is an address-entry aid. Official documents take precedence if a name or administrative status changes.
