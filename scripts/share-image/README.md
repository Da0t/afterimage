# The shared link picture

`src/app/opengraph-image.jpg` is what chat and social apps show when someone
posts the site's address. It is a capture of the real app with one of the
made-up example memories shown in full. The room is the Zhou and Koltun lounge,
so the credit in the picture has to stay.

To make it again, with the app running from `pnpm build && pnpm start`:

```sh
node scripts/share-image/capture.mjs http://localhost:3000 <folder>
```

This writes `opengraph-image.jpg` (1200 by 630, copy it to `src/app/`) and
`gallery.jpg` (3200 by 1800, for the contest gallery, not stored here).
