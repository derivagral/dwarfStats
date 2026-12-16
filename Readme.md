# Dwarf Stats

Dwarf Stats is a build sharer for Dwarven Realms. Open a current character save
to see race, weapon, oath, invested attributes, both selected sigils and their
modifiers, equipped gear, affixes, anvil gains, and socketed runes.
**Copy build link** gives you a URL that opens the same build on the static site.

Equipped fossils show their total level, each leveled stat's bonus, and progress
toward the next level. The link carries the fossil's saved XP by stat.

Rupture Cards shows learned cards and marks, copy counts, completion bonuses,
the held Lords, and the Rare selected by Wild Card. The link carries these
selections alongside the equipped gear.

[Dwarf Stats on GitHub Pages](https://derivagral.github.io/dwarfStats/)

## Open a build

1. Choose a character .sav file from %LOCALAPPDATA%\ProjectAlpha\Saved\SaveGames
   on Windows.
2. Review the build and select **Copy build link**.

**Copy build link** uses the latest compact format when opened from an older
link too. Known game identifiers use catalog IDs. Identifiers from newer game
updates can still be shared as text.

The importer reads saves in the browser. The link stores the character name,
level, race, equipped weapon type, its oath and sigil picks, and an equipment
snapshot in a compressed URL fragment. The recipient only needs the link. Character IDs,
inventory, stash contents, and world data are excluded. The importer targets
the reworked Dwarven Realms save format. Reimport the save to add invested
attributes or sigils to a build link created before those features. Deep-only
socket setups show the marked upgrade on the main sigil and Hearth's
contribution to the chosen modifier.

## Run locally

### Refresh the latest build

Run `npm run snapshot -- "path/to/character.sav"` from the repository root.
You can also supply a quoted full build URL. Review and commit `public/latest.txt`
to publish the shareable character snapshot, including its name, in Git history.
After Pages deploys, [the latest build](https://derivagral.github.io/dwarfStats/#latest)
opens the updated snapshot. Regular build links still carry their own build data.

### Development

Use Node.js 20 or newer.

~~~sh
npm ci
npm run dev
npm run test:run
npm run build
~~~

The production site builds to dist/ and works at the GitHub Pages project
path. Existing character and filter links open the legacy analyzer within
that path and keep their share data when refreshed.

Pull requests targeting main run the tests and production build in GitHub
Actions. The Pages workflow builds and publishes dist/ after changes reach main.

## Refresh game labels

The catalog uses the English localization and attribute table in the game
archive, plus the Deep Rune lookup in the Windows game executable. Give repak
these paths within ProjectAlpha-Windows.pak to extract just the catalog inputs.

~~~text
ProjectAlpha/Content/Localization/Game/en/Game.locres
ProjectAlpha/Content/DwarvenRealms/Data/LocalizedDataTables/DT_Attributes.uasset
ProjectAlpha/Content/DwarvenRealms/Data/LocalizedDataTables/DT_Attributes.uexp
ProjectAlpha/Content/DwarvenRealms/UI/Data/DT_RuptureCards.uasset
~~~

Run the generator with Python 3.9 or newer. Pass the extracted
ProjectAlpha/Content directory and the matching shipping executable.

~~~sh
python extraction/generate-build-catalog.py "path/to/extracted/ProjectAlpha/Content" "path/to/ProjectAlpha/Binaries/Win64/ProjectAlpha-Win64-Shipping.exe"
~~~

Commit `src/data/buildCatalog.generated.json` and `src/data/buildShareIds.generated.json`.
The share ID list is append-only because existing links use its positions.
The generator preserves retired IDs and appends new ones. To update the IDs
from the checked-in catalog, run `python extraction/generate-build-catalog.py --share-ids`.
Keep raw saves and extracted game packages outside the repository.
