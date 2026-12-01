# Bluebell Bakehouse — Known Limitations

1. **External Infrastructure & Deployment Blockers (Not Code Defects):**
   - Vercel `NEXT_PUBLIC_API_URL` previously referenced a missing `backend-internal-url` secret.
   - Staging/production Render services and MongoDB Atlas isolation/credentials have not yet been verified live in this handover pass.
2. **Pending Live Provider Verification:**
   - Razorpay live/sandbox webhook, Brevo live email delivery, Cloudinary live upload/delete, and Google OAuth live origin redirects have been verified via automated Vitest integration/mocked suites only — live staging execution is still required.
3. **WhatsApp Business Messaging:**
   - Meta WhatsApp Business templates are intentionally fail-closed (`NOT_SUBMITTED`, `enabled: false`) pending Meta Business verification, template approval, and explicit owner GO decision.
4. **Pagination Window on Legacy Admin Summary Pages:**
   - `/admin/customers` and `/admin/payments` currently aggregate from `/api/orders?limit=100` (increased from 20; full server-side pagination UI for those two views can be added in a post-launch enhancement if order volume exceeds 100 recent records).
5. **Next.js 16 `middleware.ts` Notice:**
   - Next.js 16.3.3 prints a non-blocking deprecation warning recommending `proxy` instead of `middleware.ts` in future Next.js major versions.
