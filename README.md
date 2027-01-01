# Sarnat exam — animated HIE staging

An animated, interactive teaching page for the modified Sarnat neurological examination used to stage neonatal encephalopathy. Single self-contained file (`index.html`), no build step.

## What it does

- **Animated newborn and examiner's hand** demonstrate every component: level of consciousness, spontaneous activity, posture, tone (scarf sign, popliteal angle, heel to ear), suck, Moro, heart rate, respiration and pupils.
- **Scoring table** with animated cells for codes 1 to 3 and the sub-variants (posture, tone 3a/3b, respiration 3a/3b, pupils).
- **Staging**: normal, mild, moderate or severe, with the code for each of the six categories.
- **Consistency rules**: findings that cannot coexist are prevented, with the reason shown; unusual combinations need an explicit override.
- **Preset cases** and a **test mode** with unscored cases.

## Staging rules used

Six categories. Primitive reflexes takes the more abnormal of suck and Moro; autonomic takes the most abnormal of heart rate, respiration and pupils. Moderate or severe encephalopathy needs code 2 or 3 in at least three categories; the majority decides between them, and a tie is settled by level of consciousness. Fewer abnormal categories, or a hyperalert or irritable infant, are shown as mild.

## Use

Open `index.html` in a browser, or serve the folder with GitHub Pages (Settings → Pages → deploy from the main branch).

## Note

The consistency rules are teaching logic derived from the staging definitions, not a published standard. Cases are illustrative, not patient data. For education only; not for clinical decision-making.
