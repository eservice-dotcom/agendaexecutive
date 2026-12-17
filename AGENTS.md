# Architecture rules

- Keep Bondi identifier and passenger-text mapping in a pure, tested helper so reservation O.S. and per-service SHT remain distinct across import paths.
- Identify Bondi imports by full SHT, not shared O.S., so sibling services cannot overwrite each other; recognize legacy records stored with full service code in O.S.
- Contract representative name uses the existing contratante_contato field; profession, identity document and phone have separate persisted fields to keep representative and company data distinct in forms and printing.- Team membership is a row in user_permissions: RLS on shared tables checks public.is_team_member(), and create-user inserts the row, so self-signup accounts get no data until an admin registers them.

- Keep client hiring in the existing forma_contratacao column and supplier hiring in forma_contratacao_fornecedor; map both on create, read, edit and clone to preserve independent selections without changing legacy rules.
- Use the shared ContratacaoSelect in service forms for built-in and manually entered hiring types, so custom text stays editable without changing legacy values or driver rules.
- Service dialogs show both hiring fields after passengers instead of a separate Tipo selector; saving must accept blank tipo and preserve existing tipo values on edit to avoid rewriting historical classifications.
- Store reusable hiring names in tipos_contratacao and share a user-scoped TanStack Query key across both selectors; clear catalog queries on account changes to prevent cached data crossing the approved-team boundary.
- Cadastros exposes only hiring types in its dedicated tab, not legacy service types; it shares the catalog and user-scoped query key with both service selectors.
- Hiring catalog edits and deletions change catalog rows only, not existing service text; require team membership and verify a returned row before announcing success.
- All hiring options, including former defaults, come only from the persisted catalog so deletion is effective; preserve legacy transfer/diaria values when selecting their original names.
- The public /motorista/:token page talks only to the driver-service function, which resolves the per-service link_motorista_token and writes through the service_role-only registrar_dados_motorista RPC; anon gets no table access, and the RPC refuses deleted, billed or currently locked services so office edits are not overwritten.
- The agenda reloads on INSERTs to the small agenda_motorista_avisos doorbell table, not on agenda_items changes, because this backend's realtime schema has no realtime.send/messages and agenda rows are large and bulk-written.
- Driver links are built by src/lib/driverLink.ts and point to the published site when generated from a preview host, since previews sit behind the platform sign-in.
- Statement import parses files in pure helpers (src/lib/extrato.ts) and records every confirmed or ignored line in extrato_lancamentos, unique per account, type and line key, so re-imports are skipped and past classifications feed suggestions; nothing is written without per-line confirmation.
- A card invoice not paid in full is planned by the pure planejarFatura helper: purchases stay at full value, a negative contas_pagar entry offsets the unpaid part at the due date and the balance or instalments stay open, all keyed "saldo-fatura:<due date>" in extrato_lancamentos so expenses are never counted twice and the plan cannot be saved twice.
