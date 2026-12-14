# Profile pictures

Ten bundled profile pictures (`avatar-01` … `avatar-10`). No frontend code references them by name; stored profile picture URLs may still point at these paths, so keep the filenames stable.

- Style: **Lorelei** by Lisa Wischofsky, from [DiceBear](https://www.dicebear.com/styles/lorelei/).
- Licence: **CC0 1.0** (public domain), so they can be used and changed without credit.
- Made with the DiceBear HTTP API (`https://api.dicebear.com/9.x/lorelei/svg`), one seed each, happy mouths only, a flat Bauhaus-colored background. They are bundled here so the app never calls an outside service.

Keep these files and names for existing profile URLs. For people without a photo and with a stable seed, the shared `UserAvatar` component now generates its Lorelei fallback locally with the DiceBear JavaScript SDK. Initials are available if generation cannot be used.
