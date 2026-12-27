# Security Policy — MargoTint

## Supported Versions

| Version | Supported |
|---|---|
| `0.1.x` | Yes |

## Security Architecture

- **Chrome Manifest V3 Strict CSP:** Zero remote code execution, zero `eval` / `new Function`, and zero external runtime dependencies.
- **Input & CSS Sanitization:** All persisted and runtime settings are validated strictly against finite numeric bounds and `#RRGGBB` hex color patterns before being applied via CSS custom properties (`style.setProperty`).
- **Isolated DOM & Message Boundaries:** Optional on-player controls are encapsulated inside a closed Shadow DOM root (`mode: 'closed'`). Extension message handlers strictly verify `sender.id === chrome.runtime.id`.

## Reporting a Vulnerability (EU CRA Readiness)

Please **do not** disclose security vulnerabilities in public issues.

- Report vulnerabilities privately via GitHub Private Vulnerability Reporting on the repository's **Security** tab or via the support contact published at https://crispvanelabs.com.
- **Response Targets:**
  - Acknowledgement within **24 hours** for actively exploited or critical vulnerabilities.
  - Triage assessment and remediation timeline within **72 hours**.
