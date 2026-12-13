# Save recovery review — 2026-12-13

Malformed saved menu records and named save/profile collections could stop the editor at startup. Invalid item-library data could also crash the save action. Loading a slot that had changed or disappeared could replace the current document before reporting a failure.

- Validate saved menus and JSON imports before migration and rendering. Reject malformed nested records while keeping the current menu.
- Start with a usable editor when previous data is unreadable; preserve the original value in a recovery key before a later save overwrites it. If that recovery write fails, keep the original stored value and show the existing unsaved/backup state.
- Apply the same preservation to named slots, shop profiles and item libraries. Keep the current menu if a selected slot cannot be loaded. Use dictionaries without inherited properties so special save names remain serializable.
- Report file reader failures. Existing save format, continuous-input debounce, free/Pro boundaries and prices are unchanged.

Verification:

- All 78 repository tests passed, including 4 new recovery regressions. Paired MiseFits tests: 50 passed.
- Browser checks passed for quota errors, JSON backup, immediate pagehide, long edit bursts, invalid imports, successful import/reload, corrupt main/slot/profile/item-library data, and preservation of original data before replacement.
- Japanese/English and phone/tablet/desktop/landscape matrix passed, including all 18 MenuFits and 30 MiseFits localized starters in Web and Android asset environments. Pro demo 8 cases, restore simulation 8 cases, backup/output/reload 4 cases passed. Preview, Undo and print CSS remained correct.
- Pixel 9a used isolated audit packages and fictitious data. Actual WebView save, pause flush, rotation, process restart, native document picker JSON export/reimport and another restart passed. The exported MenuFits JSON was 4,048 bytes; shop and item names matched. Audit files/apps were removed; production packages/data were unchanged.
- Android native release unit tests: 18 passed. No real purchase or physical print was performed.

Security: local data only; no added server, permission or dependency. Corrupt data is preserved before overwriting, and quota errors do not replace the previous value. Balance: free editing, Pro features, price and export restrictions were tested and retained.

This PR publishes the Web fix. Android checks used a rebuilt candidate; the current Play code 7 does not contain these Web fixes until a separate Android update is submitted and distributed.
