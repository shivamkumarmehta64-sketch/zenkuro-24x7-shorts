# @ZenkuroAnime Original Clips Vault (Cutline v14)

Drop your own original or licensed vertical clips (`.mp4`, `.mov`, `.webm`) into `clips/` and register each file in `assets/asset-manifest.json`.

## Selection Priority
1. **Creator-owned original clips** (`ownershipCategory: "creator_owned"`, `verificationStatus: "verified"`)
2. **Verified licensed video assets** (`ownershipCategory: "licensed"`, `verificationStatus: "verified"`)
3. **Original multi-template motion graphics** (locked to `artifact_only` / `ARTIFACT_READY` preview)

## Automated Checks Run on Every Clip
- File existence & extension (`.mp4`, `.mov`, `.webm`)
- `ffprobe` resolution & portrait / clean HD center-crop validation
- SHA-256 duplicate detection across clips
- Canonical 12-field rights & attribution verification
