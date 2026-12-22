# Releasing

Installed copies look for a newer release on GitHub at launch and every four hours. They download it in the background and install it when the app quits, or at once from **Restart to update**. A copy that can't start still does this while its error is open, and the error links to the latest release.

## Set up once

1. **Make the repository public.** Installed copies read its releases without signing in, so none can update while it's private.
2. **Get a Developer ID Application certificate.** macOS only installs an update signed by the same developer as the running app. Only the Apple account's Account Holder can make one.
   1. In Keychain Access, choose Certificate Assistant, then Request a Certificate From a Certificate Authority, and save the request to disk.
   2. At [developer.apple.com](https://developer.apple.com/account/resources/certificates/add), choose Developer ID Application, upload the request and download the certificate.
   3. Open the certificate to add it to the login keychain. `security find-identity -v -p codesigning` then lists it.
3. **Save the notarization login** in the keychain under the name the release script uses. It asks for the Apple ID, an [app-specific password](https://account.apple.com) and the Team ID:

   ```bash
   xcrun notarytool store-credentials rowsurf
   ```

Back up the certificate with its private key. Without them, a new certificate from the same team still works, but one from another team doesn't.

## Release

From a clean `main`:

1. Set the version, which commits and tags it, then push both:

   ```bash
   npm version minor
   git push --follow-tags
   ```

2. Build, sign, notarize and upload every platform to a draft release:

   ```bash
   npm run release
   ```

   It stops if the Mac app can't be signed or notarized.

3. Install the draft's DMG and check it, then publish the draft on GitHub. Copies start to update once it's published.

To withdraw a release, publish a newer one. Copies never go back to an older version.

## Database changes

From the first release, only add migrations. `npm run migration` writes a new one for each schema change, so never edit or regenerate one that has shipped. Existing databases never get an edit, and a regenerated one fails on them, so the app doesn't open.

Before it applies a new migration, the app copies the database to `rowsurf.sqlite.backup` beside it, over the last copy. To go back to it, quit RowSurf, delete `rowsurf.sqlite-wal` and `rowsurf.sqlite-shm`, and rename the copy to `rowsurf.sqlite`. Install a fixed version before opening it, as the same one would apply the migration again.

## What can't change

After the first signed release, these keep installed copies updating:

- the `appId` in `electron-builder.ts`, and the Apple team that signs;
- the repository's address, unless GitHub redirects the old one, as it does after a rename or transfer until something else takes the old name. It's in `electron-builder.ts`, `src/main/index.ts` and Preferences.

`productName` also names the folder that holds the user's data, so a new name opens an empty app.

## Platforms

- **macOS:** the updater installs from the ZIP, so a release needs it as well as the DMG. An app opened from the DMG can't update until it's moved to Applications, which it offers to do at launch.
- **Windows:** the installers aren't signed, so SmartScreen warns on the first install. Updates aren't checked for a signature either.
- **Linux:** only the AppImage updates itself.
