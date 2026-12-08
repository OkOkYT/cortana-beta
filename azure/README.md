# Azure app registration

This folder keeps a local copy of the Entra ID app registration used by Cortana Beta.

- `app-registration.json` — the settings the app needs (client ID, redirect URIs, scopes).
- `manifest.json` — the full manifest exported from the tenant.

The registration already exists. To refresh the export:

```powershell
az ad app show --id 19535bda-ac54-4e6e-bc3d-81169d6e1862 -o json > azure/manifest.json
```

Sign-in uses a public client with the Windows account broker (WAM), so there is no client
secret to store. Personal Microsoft accounts sign in through the
`9188040d-6c67-4c5b-b112-36a304b66dad` tenant.
