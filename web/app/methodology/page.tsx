import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate, TECHNOLOGY_LABELS } from "@/lib/format";
import { TECHNOLOGIES } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Methodology · Wattlas",
  description:
    "Where the data comes from, how it is processed and checked, definitions, privacy rules and known limitations.",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed">{children}</div>
    </section>
  );
}

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="underline decoration-rule underline-offset-2 hover:text-ink">
    {children}
  </a>
);

export default async function Methodology() {
  const data = await loadExplorerData();
  const manifest = data.ok ? data.manifest : null;

  return (
    <>
      <Header asOf={manifest ? formatDate(manifest.as_of) : undefined} />
      <main className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
        <h1 className="font-serif text-4xl">Methodology</h1>
        <p className="mt-4 text-lg text-ink-muted">
          How Wattlas turns the official register into the numbers, maps and charts on this
          site, and what to keep in mind when reading them.
        </p>

        <Section title="Source and licence">
          <p>
            All unit data comes from the Bundesnetzagentur&rsquo;s{" "}
            <A href="https://www.marktstammdatenregister.de/MaStR/Datendownload">
              Marktstammdatenregister (MaStR)
            </A>
            , the official register of all electricity generation and storage units in Germany.
            We use its daily bulk export (&ldquo;Gesamtdatenexport&rdquo;).
          </p>
          <p>
            Data © Bundesnetzagentur, licensed under the{" "}
            <A href="https://www.govdata.de/dl-de/by-2-0">
              Datenlizenz Deutschland – Namensnennung – Version 2.0
            </A>{" "}
            (DL-DE-BY-2.0). The data has been processed by Wattlas as described on this page.
            State and district boundaries: © GeoBasis-DE / BKG (2026), dl-de/by-2-0. Basemap:
            OpenFreeMap, © OpenMapTiles, data from OpenStreetMap.
          </p>
        </Section>

        <Section title="How the data is processed">
          <p>Every morning an automated job runs four steps, each with its own check:</p>
          <ol className="list-decimal space-y-2 pl-6">
            <li>
              <strong>Download</strong> the export (about 3.3 GB) and verify that it is complete,
              recent and undamaged.
            </li>
            <li>
              <strong>Extract</strong> solar, wind, storage, biomass and hydro units into one clean
              table: about 9.6 million units. Codes are translated, privacy rules applied and
              implausible values removed (see below).
            </li>
            <li>
              <strong>Summarise</strong> into the files this site reads: individual units from
              100 kW, and totals for every unit by technology, status, size, district and month.
            </li>
            <li>
              <strong>Publish</strong>: if every check passes, the site updates. If any check
              fails, the site keeps showing the last good data.
            </li>
          </ol>
          <p>
            Installed capacity is cross-checked daily against{" "}
            <A href="https://www.energy-charts.info">Fraunhofer ISE Energy-Charts</A>, which also
            builds on MaStR. Differences are usually well below 1%.
          </p>
        </Section>

        <Section title="Definitions">
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong>Capacity</strong> is gross capacity (Bruttoleistung), as in the
              Bundesnetzagentur&rsquo;s own statistics. For solar this is module (DC) power.
            </li>
            <li>
              <strong>In operation</strong> counts units with that status only. Planned,
              temporarily shut down and permanently shut down units can be selected separately.
            </li>
            <li>
              <strong>Went online</strong> is the commissioning date (Inbetriebnahmedatum).
              Planned units have no commissioning date and drop out when a period is selected.
            </li>
            <li>
              <strong>Added this year</strong> counts units commissioned since 1 January,
              regardless of their current status. It is a gross figure: decommissioned units are
              not subtracted.
            </li>
            <li>
              <strong>Storage</strong> covers batteries, pumped hydro and other storage types.
              Storage capacity in kWh is usable capacity, recorded per storage plant and split
              evenly over the plant&rsquo;s units.
            </li>
            <li>
              <strong>Offshore wind</strong> is shown in two regions, North Sea and Baltic Sea,
              using the register&rsquo;s own sea field. It belongs to no district.
            </li>
            <li>
              <strong>Size classes</strong>: under 10 kW, 10–100 kW, 100 kW–1 MW, 1–10 MW and
              10 MW or more.
            </li>
          </ul>
        </Section>

        <Section title="Late registrations">
          <p>
            Units are often registered weeks or months after they go online, so the most recent
            months are always incomplete. For each technology we measure how long it takes until
            90% of units are registered. Charts shade the period after that date.
          </p>
          {manifest && (
            <table className="figures mt-2 w-full max-w-md text-sm">
              <thead className="border-b border-rule text-left text-ink-muted">
                <tr>
                  <th className="py-1 font-medium">Technology</th>
                  <th className="py-1 font-medium">Possibly incomplete after</th>
                </tr>
              </thead>
              <tbody>
                {TECHNOLOGIES.filter((t) => manifest.incomplete_after[t]).map((t) => (
                  <tr key={t} className="border-b border-rule/60">
                    <td className="py-1">{TECHNOLOGY_LABELS[t]}</td>
                    <td className="py-1">{formatDate(manifest.incomplete_after[t]!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title="Privacy">
          <p>
            Many small units belong to private individuals. For these, the site never shows a
            unit name, operator name or exact location; they appear only in district totals.
            Units whose operator is unknown are treated the same way. Operator names are shown
            for companies, and only for units of 1 MW or more.
          </p>
          <p>
            Individual units appear on the map and in tables from 100 kW. Smaller units count in
            all totals, charts and the district map.
          </p>
        </Section>

        <Section title="Data quality rules">
          <ul className="list-disc space-y-2 pl-6">
            <li>
              Storage capacity above 24 hours per kW of power (100 hours for pumped hydro) is a
              registration error and is left empty.
            </li>
            <li>
              Impossible commissioning dates are left empty: solar before 1983, batteries before
              2000, and any date after the export date.
            </li>
            <li>Coordinates outside Germany and its sea area are left empty.</li>
            <li>
              Some hydro and solar units carry the placeholder date 1 January 1900; they are kept,
              but charts start in 2000.
            </li>
          </ul>
          <p>Every rule is counted in a daily report, so changes in the data stay visible.</p>
        </Section>

        <Section title="Turbine makers and auctions">
          <p>
            Turbine makers come from the manufacturer name each operator registers in MaStR. Spellings
            and company histories are grouped into brands (for example REpower and Senvion, or Siemens,
            Gamesa and Siemens Gamesa); the rules are public in the pipeline configuration. Models are
            grouped by rotor size (all V162 variants count as V162).
          </p>
          <p>
            Auction results come from the Bundesnetzagentur: the published figures of each onshore wind
            round (volume, ceiling, lowest, average and highest award value) and its award list. Each
            award lists its turbines by MaStR register number, which links it to the register (maker,
            model, status). Prices of single bids are not published, so prices per company cannot be
            shown.
          </p>
          <p>
            Bidders are sorted into company groups and types (developers and IPPs, utilities and
            Stadtwerke, citizen and local) by keywords in their company name. Many bidders are project
            companies whose name does not reveal their owner. For these, the office address that the
            operator company registered in the Marktstammdatenregister is used: if the other companies
            registered at that address belong to one group, the award counts for that group (for
            example, many project companies sit at their developer&apos;s head office). Addresses are only
            used for this grouping and are never published. A company announcement that names the
            project assigns the award by hand (each assignment cites its source). One register rule
            follows, marked as likely: if the award&apos;s only operator company has its office and all
            its turbines within 30 km and shares its address with at most three companies, it counts as
            a local company (tested on awards with a known owner: 79% of those it marks are citizen or
            municipal). A rule that assigned awards to the group running turbines next door was tested
            too and dropped: it was right only about half the time. Everything else stays “not
            attributed”. Company-announced round totals are shown next to
            ours as a cross-check. Names of
            bidders that are not companies are never shown. Types: developers and IPPs (including
            Alterric), utilities (RWE, EnBW, Vattenfall, Uniper, …), Stadtwerke and municipal companies
            (including enercity and Trianel), citizen and local, not attributed.
          </p>
          <p>
            Full-load hours, site quality (Gütefaktor) and correction factor (Korrekturfaktor) of awarded
            projects are estimates: each turbine is placed through its MaStR record, the Deutscher
            Wetterdienst 200 m wind grid (mean wind 1981–2000 at 80 and 100 m) gives the wind at hub
            height, and a generic power curve from rating and rotor diameter gives the yield, net of 12 %
            typical losses. The quality factor compares the same turbine with the EEG reference site
            (6.45 m/s at 100 m); the correction factor follows the EEG table of the bid year. The value a
            project receives is estimated as the round&apos;s average award value times that factor,
            because single bids are not published. Rounds before May 2019 list old register numbers that
            cannot be linked and are left out.
          </p>
        </Section>

        <Section title="Solar auctions and success drivers">
          <p>
            Solar awards link to the register through the award number that each solar plant&apos;s EEG
            record carries. Parks not yet registered are placed at the centre of their municipality.
            Yield is estimated from the Deutscher Wetterdienst radiation grid (1991–2020) and the type of
            system (fixed south, east-west or tracker) with a typical performance ratio. A park counts as
            having a battery if the register says so, if a battery is linked to the award, or if a battery
            of at least 500 kW stands within 1 km. A portfolio is two or more awards of one company in the
            same district and round.
          </p>
          <p>
            Wind site quality is calibrated with the ratio of estimated to reference yield that operators
            declare in the register for several thousand turbines; where a turbine has a declared value,
            that value is used. To see what distinguishes winners, all wind turbines with a permit are
            compared: BNetzA only publishes winning bids, so turbines without an award may still bid, may
            have lost, or may sell their power without EEG support.
          </p>
          <p>
            &quot;Rise and fall&quot; compares each company group&apos;s share of awarded capacity in the
            first and last third of the years. Because losing bids are not published, &quot;rounds with
            an award&quot; counts the rounds since a group&apos;s first award, not its bids; the
            year-to-year swing is the coefficient of variation of its yearly awarded capacity. Business
            models, financing and exits are hand-collected from company and press sources; each
            statement links its source, and the list is not complete.
          </p>
          <p>
            &quot;A market under strain&quot; counts an award as running when its linked units are in
            operation in the register; late registrations make recent rounds look less built. The wind
            deadline is the publication date plus 36 months (§ 36e EEG), which BNetzA can extend.
            Submitted bid volumes come from BNetzA press releases, because the round pages only list the
            awards. Unbuilt capacity of companies in insolvency or restructuring uses the company facts
            above. The listed dangers are our assessment.
          </p>
          <p>
            The grid page uses the register&apos;s grid connection points: each large unit is assigned
            the grid operator, the TSO control area and the voltage level of its connection point. The
            control area shown per district is the one most of its large units connect to. Large
            electricity consumers are those registered in the register (connected at high or extra-high
            voltage). It is not a load-flow model. Congestion costs, rules and demand facts come from
            the linked sources. The players page combines company reports (linked per company) with
            each company&apos;s German auction results; momentum is our assessment.
          </p>
        </Section>

        <Section title="Project economics and merchant prices">
          <p>
            For every past onshore wind and solar award with the needed data, a cash-flow model estimates
            investment (Deutsche WindGuard 2024 formula for wind; Fraunhofer ISE and the Danish Energy
            Agency for solar), yield (DWD-based model), opex and financing, and computes project IRR,
            equity IRR and value per kW, pre-tax and nominal. Three cases: the EEG award only for 20
            years; the full life (30 years wind, 40 years solar, in line with land-lease terms) with the
            award only in the EEG years and merchant sales afterwards; and the main case, EEG, then
            merchant. Projects stay in the EEG for all 20 years: the floating market premium pays the award
            as a floor, and when the market pays more, the project keeps it. After the EEG years the
            project sells merchant at the market price path. An alternative case, EEG, then PPA, sells
            under a PPA 10 % below the market price instead. Each revenue stream is valued at the hurdle
            for its risk: the regulated hurdle for the EEG award floor and opex (= WACC), the contracted
            hurdle for PPA revenue (WACC + 1 point) and the merchant hurdle for market revenue, i.e. the
            upside above the award in the EEG years and merchant sales after them (WACC + 2.5 points;
            contracted and merchant are our assumptions). The hurdle IRR of a project weights each hurdle
            by its share of revenue (present value at the regulated hurdle): hurdle = regulated × floor
            share + merchant × market share (+ contracted × PPA share). Example: if 38 % of a wind
            project&apos;s revenue is the award floor and 62 % market revenue, its hurdle is 5.8 % × 0.38 +
            8.3 % × 0.62 ≈ 7.35 %. Why these levels: the regulated hurdle is the nominal WACC in
            Fraunhofer ISE&apos;s 2024 cost of electricity study, because EEG income is fixed by law; a PPA
            fixes the price but is agreed years later and carries the buyer&apos;s credit and profile risk
            (+1 point); merchant revenue carries full price risk (+2.5 points). The two premiums are our
            assumptions from market practice, not taken from a study. We benchmark them against published
            figures: IRENA finds onshore wind and PV cost of capital about 200–300 bp above the government
            bond, which with today&apos;s Bund yield gives 5.4–6.4 %; Agora Energiewende uses 5.5–9 % (wind)
            and 4–8 % (PV) from low- to high-risk financing; Grant Thornton reports 100–300 bp more for
            merchant than for contracted projects. German figures from 2019–21 (1–2.5 %) date from the
            zero-interest years. Rates used: wind regulated 5.8 %, contracted 6.8 %, merchant 8.3 %,
            equity target 8 %, debt 79 % at 4.94 %; solar regulated 5.3 %, contracted 6.3 %, merchant
            7.8 %, equity target 6.5 %, debt 80 % at 5.0 % (WACC, equity and debt from Deutsche WindGuard
            2024 and Fraunhofer ISE 2024).
          </p>
          <p>
            The merchant price path uses what wind and solar actually earned on the day-ahead market in
            each past year (SMARD), then the wholesale price of the open Ariadne technology-mix scenario
            (Kopernikus-Projekt Ariadne 2025, PyPSA-DE, CC BY 4.0), converted to nominal euros and
            multiplied by today&apos;s capture rate of each technology. It is a scenario, not a forecast;
            award values are the past auction results, and no future EEG or auction prices are forecast.
            The 2022–23 revenue cap (90 % of revenue above award + 3 ct skimmed, December 2022 to June
            2023) is applied as a yearly approximation. Not counted: negative-price hours without
            premium and lenders sizing debt on the award floor.
          </p>
          <p>
            Calibration: winners in competitive auctions should bid roughly at their hurdle, so our model
            is checked against that. The price path starts from the average of the last three complete
            years, not one unusual year; capture rates fall from today&apos;s level to 75 % (wind) and 40 %
            (solar) of baseload by 2035, as wind and solar keep growing; direct marketing and balancing
            cost 0.3 ct/kWh, and leases take 8 % of revenue above the award level (our assumptions from
            market practice). An after-tax IRR (30 % trade and corporate tax, straight-line depreciation)
            is shown next to the pre-tax one. For each round we also solve for the market price at which
            the median winner earns exactly its hurdle: the market the winners need, shown on the cost
            pages and in the auction report.
          </p>
        </Section>

        <Section title="Known limitations">
          <ul className="list-disc space-y-2 pl-6">
            <li>
              The register is only as good as its entries: operators register and update their
              own units, and corrections can appear later.
            </li>
            <li>
              About a quarter of solar units of 100 kW or more belong to private individuals and
              therefore have no position on the map.
            </li>
            <li>
              District boundaries are generalised (scale 1:2.5 million); they are meant for
              overview maps, not for parcel-level analysis.
            </li>
          </ul>
        </Section>

        <Section title="Open source">
          <p>
            Code, data contracts and full documentation:{" "}
            <A href="https://github.com/JURenewables/mastr-radar">
              github.com/JURenewables/mastr-radar
            </A>
            .
          </p>
        </Section>
      </main>
    </>
  );
}
