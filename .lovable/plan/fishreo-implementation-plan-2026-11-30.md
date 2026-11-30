# FishReo implementation plan

## Experience
- Replace the template home with a branded FishReo sign-in and registration experience for boaters and buyers.
- Build a responsive, shared workspace shell with role-specific navigation, a clear account area, and separate boat and buyer dashboards.
- Add the requested auction, direct-sale, fisherman, payment, purchase-history, and reporting screens with loading, empty, error, and confirmation states.

## Data and behavior
- Use Lovable Cloud for sign-in and persistent application records; never substitute sample rows for live data.
- Keep boat and buyer access separate, validate all inputs, and enforce auction and payment rules at the trusted data boundary.
- Use backend-provided auction timing and confirmed totals; prepare a live-update subscription pattern for auction changes.
- Hold account-profile schema and registration persistence until the profile-data answer is received.

## Technical details
- Keep TanStack Start routing and the generated Cloud integration; use authenticated route groups and server-validated operations.
- Add the smallest necessary schema and policies through the managed database workflow, with explicit grants and row-level access rules.
- Use the existing Tailwind v4 token system, shared UI components, and per-page metadata; verify navigation and primary workflows in the preview.
