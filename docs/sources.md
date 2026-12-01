# Data sources and licences

Checked live on 31 Oct 2026 (WP34). Every source the site or the data hub
uses is listed here, with its licence, the attribution it requires and how
we access it. A source is only used once it appears in this file.

## In use

| Source | What | Licence | Attribution (exact) | Access |
|---|---|---|---|---|
| **Marktstammdatenregister** (Bundesnetzagentur) | Every generation and storage unit | DL-DE-BY-2.0 | © Bundesnetzagentur, DL-DE-BY-2.0, data processed | Daily bulk export, no account |
| **BKG VG2500** | State and district boundaries | dl-de/by-2-0 | © GeoBasis-DE / BKG (2026) | Download, no account |
| **BNetzA onshore wind auctions** (Ausschreibungen Wind an Land) | Award lists (.xlsx: bidder, award, kW, turbine register numbers) and published round results (volume, ceiling, lowest/average/highest award value) | .xlsx: Datenlizenz Deutschland – Namensnennung (per the BNetzA imprint, "falls nicht anders gekennzeichnet"); round figures are published facts, website text itself CC BY-ND 4.0 (not copied) | "Bundesnetzagentur, Ausschreibungen Wind an Land", data processed | Round pages and list downloads, no account (contract v1.5 draft) |
| **DWD radiation grid** (1 km, mean annual global radiation 1991–2020) | Solar yield estimate of awarded parks | CC BY 4.0 | "Deutscher Wetterdienst" | opendata.dwd.de, no account (contract v1.7) |
| **BNetzA solar and innovation auctions** | Award lists and round results (ground-mounted solar since 2019, innovation since 2020) | as for the wind auctions (.xlsx: Datenlizenz Deutschland – Namensnennung) | "Bundesnetzagentur, Ausschreibungen Solaranlagen erstes Segment / Innovationsausschreibungen", data processed | Round pages and list downloads, no account |
| **DWD wind grid** (200 m, mean wind 1981–2000 at 10–100 m, Weibull parameters) | Wind at each awarded turbine for the yield estimate | CC BY 4.0 | "Deutscher Wetterdienst" | opendata.dwd.de, no account (contract v1.6 draft) |
| **Company and press sources** (company press releases, pv magazine, pv-tech, TaiyangNews, GWEC, …) | Hand-checked facts on business models, financing, retreats and turbine makers worldwide | Facts only, restated in our own words; no text or images copied | The source URL next to each statement | Read by hand, listed in `pipeline/config/company_facts.yaml` (contract v1.7) |
| **Grid and company reports** (Bundesnetzagentur congestion figures via press and parliament answers, TSO and DSO statements, annual reports of the listed companies) | Grid context (congestion costs, rules, demand) and the Players page | Facts restated in our own words with a link | The source URL next to each statement | `pipeline/config/grid_facts.yaml`, `pipeline/config/players.yaml` (contract v1.7) |
| **Netztransparenz.de** (the four German TSOs) | Redispatch and countertrading measures since 2021 (Web API) | Imprint: content copyrighted, reproduction needs written consent unless legally permitted. We publish only our own aggregates (monthly totals, top lists), never raw rows. Written permission requested? → open decision | "Netztransparenz.de (German TSOs), processed by Wattlas" | OAuth2 client credentials from GitHub Secrets (contract v1.8) |
| **ENTSO-E Transparency Platform** | Physical cross-border flows of DE-LU | Free reuse with attribution under the platform's terms | "ENTSO-E Transparency Platform" | Security token from GitHub Secrets (contract v1.8) |
| **Deutsche WindGuard**, Kostensituation der Windenergie an Land, Stand 2024 (for the Federal Ministry for Economic Affairs) | Onshore wind capex and opex by component, turbine price trend 2015–2024 | Published study; figures cited as facts with source, no charts or text copied | "Deutsche WindGuard (2024), Kostensituation der Windenergie an Land" | Ministry PDF, read by hand into `pipeline/config/costs.yaml` (contract v1.11) |
| **Fraunhofer ISE**, Stromgestehungskosten erneuerbare Energien (2024, 2021, 2018) | Capex and opex ranges, cost of electricity | Published study; figures cited as facts with source | "Fraunhofer ISE, Stromgestehungskosten erneuerbare Energien" | PDFs, read by hand into `costs.yaml` (contract v1.11) |
| **Danish Energy Agency**, Technology Data for Generation of Electricity and District Heating | Capex and opex breakdown, projections to 2050 (onshore wind sheet Feb 2024, solar PV sheets Aug 2026) | CC BY 4.0 | "Danish Energy Agency, Technology Data (CC BY 4.0)" | Excel data sheet, read by hand into `costs.yaml` (contract v1.11) |
| **IRENA**, Renewable Power Generation Costs in 2024 | Installed costs Germany (from charts, approx.) and Europe (tables), O&M | Free use with acknowledgement of IRENA as source and copyright holder | "IRENA (2025), Renewable Power Generation Costs in 2024" | PDF, read by hand into `costs.yaml` (contract v1.11) |
| **SMARD day-ahead prices** (Bundesnetzagentur) | Hourly day-ahead price DE-LU with solar and onshore wind generation → monthly and yearly capture prices for the profitability model; only these derived averages are published, never the hourly price series | CC BY 4.0 for SMARD market data; SMARD notes (checked 1 Dec 2026) that the licensing of wholesale prices is under review in the HEDWIG proceedings and a new concept is planned. Fallback if reuse is restricted: ENTSO-E day-ahead prices (token already in use) | "Bundesnetzagentur \| SMARD.de" | JSON API, no account, `mastr-radar market-fetch` (contract v1.12) |
| **Kopernikus-Projekt Ariadne**, Szenarien zur Klimaneutralität 2045 (2025), scenario data v1.0 | Wholesale electricity price per five-year step (PyPSA-DE, KN2045_Mix; band from all six scenarios) → merchant price path of the profitability model | CC BY 4.0 (© Ariadne Konsortium) | "Kopernikus-Projekt Ariadne (2025), Szenarien zur Klimaneutralität 2045, CC BY 4.0" with a link to the scenario explorer | xlsx download from the scenario explorer, values read into `pipeline/config/profitability.yaml` (contract v1.20) |
| **Cost-of-capital benchmarks**: IRENA (2023) The cost of financing for renewable power; Fraunhofer ISI et al. (2021) AURES II D5.2; Agora Energiewende (2025) A new investment instrument; Grant Thornton UK & Clean Energy Pipeline (2026) Cost of Capital and Valuation report; Sánchez Canales & Hirth (2026, arXiv 2605.23400); ECB long-term interest rate Germany | Published cost-of-capital levels and risk premiums → benchmark for our three hurdles | Figures cited as facts with source; IRENA free use with attribution; arXiv CC BY 4.0 | Study name per figure, linked | Read by hand into `pipeline/config/profitability.yaml` (`hurdle_benchmarks`, contract v1.20) |
| **OpenStreetMap power grid via PyPSA-Eur** (Zenodo 23896564) | Lines ≥ 220 kV and substations | ODbL 1.0 (share-alike for the derived layer) | "© OpenStreetMap contributors (ODbL), via PyPSA-Eur" | Zenodo download, `mastr-radar infra-fetch` (contract v1.13) |
| **SciGRID_gas IGGIELGNC-3** (DLR, Zenodo 5079748) | Gas transmission pipelines | CC BY 4.0 | "SciGRID_gas, DLR (CC BY 4.0)" | Zenodo download (contract v1.13) |
| **Bundesnetzagentur, Wasserstoff-Kernnetz** (approval annexes) | Hydrogen core network segments and connecting projects | Datenlizenz Deutschland – Namensnennung (as for other BNetzA files) | "Bundesnetzagentur, Wasserstoff-Kernnetz; schematic by Wattlas" | xlsx downloads (contract v1.13) |
| **OpenStreetMap Nominatim** | Geocoding of hydrogen segment places and substations not found in the register | ODbL 1.0; usage policy (1 request/s, identified user agent, cached) | "© OpenStreetMap contributors" | API, cached in data/infra/geocode.json |
| **Company filings in the Lobbyregister** (Bundestag) | Annual statements for the Players page | Public documents; figures cited with source | Link per figure | Read by hand into `players.yaml` |
| **Fraunhofer ISE Energy-Charts** | Cross-check only (installed capacity) | Licence page not machine-readable (JS); not redistributed by us | Named on the methodology page | API, no account |

## Planned for Phase 7

| Source | What | Licence | Attribution (exact) | Access | Status |
|---|---|---|---|---|---|
| **SMARD** (Bundesnetzagentur) | Generation per technology and demand (*Netzlast*), 15 min, Germany and the 4 grid areas | CC BY 4.0 | "Bundesnetzagentur \| SMARD.de" | JSON API, no account | ✅ ready (WP36) |
| **DWD** Open Data | Measured sunshine (global radiation) and wind speed per weather station | CC BY 4.0 | "Deutscher Wetterdienst" (source must be named) | opendata.dwd.de, no account | ✅ ready (WP37) |
| **BKG VG250-EW** | Population per state and district (for "per resident"), boundaries as of 31 Dec 2025 | dl-de/by-2-0 | © GeoBasis-DE / BKG (2026); population: Statistische Ämter des Bundes und der Länder | Download, no account; stored in `pipeline/assets/population.json` | ✅ in use |
| **OpenStreetMap** | High-voltage power lines and substations (grid map) | ODbL 1.0 | "© OpenStreetMap contributors" | Overpass / extracts, no account | ⚠️ decision needed (share-alike, see below) |
| **netztransparenz.de** (the 4 TSOs) | Redispatch measures (grid congestion interventions) | Terms to be checked when the account exists | – | WebAPI needs a **free account** (OAuth) | ⏳ needs your registration |
| **ENTSO-E Transparency Platform** | Cross-border physical flows | Reuse allowed with attribution (ENTSO-E terms) | "ENTSO-E Transparency Platform" | API needs a **free security token** | ⏳ needs your registration |

## Not used

| Source | Why |
|---|---|
| **Destatis GENESIS API** | Needs an account; the same population figures come with BKG VG250-EW. |
| **BKG VG1000-EW** | Its population figures date from 31 Dec 2020; VG250-EW is current. |
| **IEA** | Most datasets are paid or restrict redistribution; Germany-level figures are covered by the sources above. |

## Decisions needed

1. **OpenStreetMap share-alike (ODbL):** if we publish a file derived from
   OSM grid data (e.g. `grid/lines.geojson`), that file must itself be offered
   under ODbL with attribution. This is common practice and only affects that
   one file, not the rest of the site. **Recommendation: accept.**
2. **Accounts (only you can create them):**
   - ENTSO-E: register at transparency.entsoe.eu, then e-mail
     transparency@entsoe.eu with the subject "Restful API access" to get a
     token.
   - netztransparenz: register in the WebAPI portal on netztransparenz.de to
     get client credentials.

   Tokens go into GitHub → Settings → Secrets, never into the code.

## Energy outlook and data centres (contract v1.16)

| Source | What we use | Licence |
|---|---|---|
| EEG 2023 §1, §4; WindSeeG §1; EnEfG §11 | Targets in law; data-centre efficiency rules | Official works (§ 5 UrhG) |
| BNetzA approval of the NEP scenario framework 2025 | Capacity, generation and demand by sector for 2037/2045 (A, B, C) | Official decision (§ 5 UrhG) |
| IEA Renewables 2025 | Germany shares of generation 2030 | CC BY 4.0 |
| Agora Energiewende, Climate Action Tracker, Climate Analytics, EWI/BET monitoring | Benchmarks (figures cited with source) | Cited |
| AG Energiebilanzen | Net consumption by sector 2020–2024, electricity by use 2024 | Cited |
| KBA, BWP, BDEW | EV stock, heat pump sales, heating mix | Cited |
| Bitkom / Borderstep 2026 | Data-centre capacity by state, electricity, AI share | Cited |
| KPMG data-centre benchmark 2026 | Capex and opex ranges | Cited |
| OpenStreetMap | Mapped data-centre sites | ODbL 1.0 |
| Natural Earth | Rivers for the siting screen | Public domain |

