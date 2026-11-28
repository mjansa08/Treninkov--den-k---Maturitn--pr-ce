# Tréninkový deník (Yarmill-style) – Maturitní práce

Webová aplikace pro evidenci a analýzu tréninkového zatížení v biatlonu a vytrvalostních sportech (pohled **Skutečnost / Týdenní přehled**).

## Architektura a struktura projektu

- **[`src/types/training.ts`](./src/types/training.ts)** – Datový model (`DayRecord`, `WeekDataState`, `IntensityZoneConfig`, `SportConfig`, `SporttesterActivity`).
- **[`src/config/trainingConfig.ts`](./src/config/trainingConfig.ts)** – Modulární konfigurace intenzitních zón `I1`–`I6`, výchozích sportů (`BĚH`, `KOLEČKOVÉ LYŽE`, `LYŽE`) a čisté výpočetní funkce pro denní a týdenní součty.
- **[`src/data/mockWeekData.ts`](./src/data/mockWeekData.ts)** – Ukázková data týdne (Pondělí 3. 11. – Neděle 9. 11., včetně Pátku 7. 11. a Soboty 8. 11.) s realistickými biatlonovými tréninky, střelbou a záznamy ze sporttesteru.
- **[`src/components/Header.tsx`](./src/components/Header.tsx)** – Horní lišta s přepínačem týdnů, souhrnnými KPI ukazateli, tlačítkem pro dynamické přidání nového sportu, volbou zobrazení sloupců a přepínačem **Světlý / Tmavý režim**.
- **[`src/components/daily/DailyLogColumn.tsx`](./src/components/daily/DailyLogColumn.tsx)** & **[`src/components/daily/DayCard.tsx`](./src/components/daily/DayCard.tsx)** – Levý sloupec s denními záznamy (fáze *Ráno*, *Dopoledne*, *Odpoledne*, *Tréninková střelba*, *TF ráno/večer*, *RPE dopo/odpo* a editor zón).
- **[`src/components/daily/SporttesterWidget.tsx`](./src/components/daily/SporttesterWidget.tsx)** – Widget pro importované aktivity ze sporttesteru (Garmin/Polar/Coros) včetně SVG grafu průběhu tepové frekvence a hranice ANP.
- **[`src/components/matrix/WeeklyMatrixColumn.tsx`](./src/components/matrix/WeeklyMatrixColumn.tsx)** – Pravý sloupec s interaktivní týdenní maticí (Po–Ne + Celkem + Podíl %) rozdělenou na *Obecné ukazatele (DZ, JZ, Nemoc, Závod)*, *Regeneraci*, *Hodiny zatížení (I1–I6)* a *Jednotlivé sporty*.
- **[`src/components/terminovka/TerminovkaView.tsx`](./src/components/terminovka/TerminovkaView.tsx)** – Záložka **Termínovka** v horní liště pro plánování roční přípravy po fázích a závodního kalendáře (tabulka fází, roční časová osa, filtry, detekce překryvů, tisk a export do CSV, ukládání do `localStorage`).

## Spuštění vývojového serveru

1. Ujisti se, že máš nainstalovaný [Node.js](https://nodejs.org/) (verze 18+ nebo LTS).
2. V terminálu ve složce projektu spusť:
   ```bash
   npm install
   npm run dev
   ```
3. Otevři adresu zobrazenou v terminálu (typicky `http://localhost:5173`).
