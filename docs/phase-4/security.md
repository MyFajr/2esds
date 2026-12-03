# Stage 4 Security Notes

## Threat model (Stage 4 scope)

- Malicious palette/background JSON attempting raw CSS, `url()`, scripts
- Unknown effect providers
- CSS leakage into non-ESDS notes

## Controls

- Validators reject rawCss/script/url/theme variables
- EffectRegistry skips unknown providers
- Styles scoped to `.esds-root` / owned attributes only
- No `eval`, no dynamic `Function`, no network loads from data
- Plan/stylesheet builders never emit HTML or JavaScript

## Residual risk

- Full DOM isolation depends on adapters only applying styles to owned roots
- Real Obsidian theme interaction NOT VERIFIED on device
