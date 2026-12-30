# Mnemos

An interactive 3D encyclopedia for the connections between things you learn. Follow a path from **linear algebra** through **Fourier analysis** to **harmony**, then add your own ideas.

![Mnemos knowledge map with 26 sample concepts](preview.png)

## Explore

Download `index.html` and open it in a modern browser. The complete app, including math fonts, is bundled in that file.

- Drag a vertex to move it. Drop it to save its position. Drag empty space to orbit, scroll or pinch to zoom, and Shift-drag to pan. Use the frame button to reset the camera.
- Click a node or press **/** to search titles and notes. The colored filters isolate subjects.
- Choose **+ Subcategory** in a concept to add a child in the same color. Use **Links → Parent concept** to assign an existing parent. Both types of connections can cross subjects without changing colors.
- Hover over a vertex and drag the **↗** handle above it onto a second vertex. On a touchscreen, press and hold the first vertex for half a second, then drag. Drop on empty space or press Escape to cancel.
- Choose either **Parent → Child** direction or **Related** for a plain line. Each child has one parent. Reassigning a child keeps the old parent as a related vertex. Repeat the gesture to change the type or unlink. The same options are available in **Links**.
- Hover over a parent and click its side chevron to hide or reveal the branch. On touchscreens, open the parent and tap **Show** or **Hide**. **Collapse all** gives a top-level overview.
- Open a vertex, choose the trash icon and confirm to delete it. Its children remain on the map. Export a backup first if you need to restore its notes or sketch.
- Write Markdown with inline `$x^2$` or display `$$E=mc^2$$` math. Expand the editor for a live preview on desktop. KaTeX renders equations, not entire TeX projects.
- Draw with a mouse, finger or stylus under **Sketch**. Undo removes the last stroke.
- Choose **Local → Remove sample concepts** for a fresh map. Edited examples are retained.

## Languages

Choose **English**, **Español** or **Français** in the header. The interface, sample titles and notes switch offline. Search accepts any saved language and ignores accents.

New concepts use the selected language as their original language. Older maps default to English. Edit a title or note in another language to save a separate version. Untranslated fields show the original. Changing an original does not rewrite existing custom translations.

Write in the language selected in the header. The first note can use a different language from the title. Common academic titles switch instantly using an offline glossary. After you pause typing, Mnemos translates other titles and notes into the remaining languages. Opening an existing map also fills in missing translations. Generated versions sync with the private map. Changing an original refreshes its machine translations and keeps your manual versions.

Leave Mnemos open during the first translation. Each device downloads the translation engine and required language packs on demand (roughly 20–26 MB per direction before compression). The browser caches them when possible. **Storage and backups → Translate my notes** retries unfinished translations. Review technical terms for accuracy. Sketches, code spans and math expressions stay unchanged.

[Bergamot](https://github.com/browsermt/bergamot-translator) runs in a local WebAssembly worker. The standalone build includes the worker scripts from [@browsermt/bergamot-translator 0.4.9](https://www.npmjs.com/package/@browsermt/bergamot-translator/v/0.4.9) under [MPL 2.0](https://www.mozilla.org/MPL/2.0/). Mnemos adapts the script paths at runtime for single-file use. Downloads from jsDelivr and Bergamot’s model bucket use fixed URLs and SHA-256 checks. No note text goes to a translation service.

## Data and sync

Changes save in browser local storage for the current origin and profile. Clearing site data can erase them. Use **Export JSON** for backups and **Import JSON** to move the map between devices. Imports replace the local map. Keep backups outside the repository.

For optional manual cloud sync, create a Supabase project, run [schema.sql](schema.sql) once in its SQL editor and enable email/password authentication. In **Local → Connect a Supabase project**, enter its URL and publishable key on each device. Never use a secret or service role key. Register and sign in with the same account. The database policy limits each user to their own map.

**Push map** replaces the remote snapshot. **Pull map** replaces local data. Pull before editing on another device. Concurrent edits are not merged. Signing out leaves the local copy on the device. Use a personal browser profile.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm test
npm run dev
```

Edit `app.html` and the source modules. Run `npm run build` to regenerate the standalone `index.html` before publishing to GitHub Pages from the main branch root.

- **graph.js** projects 3D coordinates onto Canvas, scales nodes by depth and degree, and handles picking, rotation and pinch gestures.
- **model.js** stores undirected links once, validates backups and removes dangling edges.
- **main.js** manages the editor, sanitized Markdown, KaTeX, sketch strokes and local persistence.
- **sync.js** handles optional Supabase authentication and snapshot transfers.

The sample map is illustrative. Personal notes, sketches and account credentials do not belong in the source tree.

## Private multi-device deployment

Use the same private HTTPS Site on desktop, tablet and phone. Sign in with the same ChatGPT account. A local file preview does not share its storage with the Site. To migrate, export JSON in the original browser and import it once on the Site. Import replaces the current map.

The private build uses Sites authentication and an R2 binding named BUCKET. It saves a JSON snapshot per authenticated user. Wait for **Synced** (green dot) before switching devices. Other tabs check for changes on return and every ten seconds. Close the editor to load pending changes. Concurrent edits require choosing a copy. Export a backup before resolving conflicts. Avoid editing in multiple tabs at once.

To release changes, run the tests and build from this repository, then run `node build-private.mjs /path/to/site/worker/index.js` with the private Sites checkout as destination. Build, validate and publish through Sites, preserving its project ID, access and BUCKET binding. GitHub commits alone do not deploy the private Site. Never expose the Worker directly on a host that allows clients to supply identity headers.

### Releases and recovery

Run `npm run release:check` to test and build both formats locally. The owner’s Codex workspace handles the two publication steps after reviewed changes. Publishing code never imports a map. Personal data and recovery files belong only in private storage.

On the private site, the first full load of an existing map in a new build (or its first overwrite) creates a release backup. Each subsequent overwrite also saves the preceding cloud copy. Find them under **Storage and backups → Recovery copies**. Choose **Restore** and confirm the date and concept count. Restoring replaces the whole cloud map across devices and creates a separate **Before restore** copy. You can also download any copy as JSON. Keep independent exports for long-term protection.
