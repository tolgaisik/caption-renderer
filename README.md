This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Rendering

Caption Maker renders transparent caption videos in two ways:

- **Local rendering** — draws the caption frames in the browser and encodes a
  transparent ProRes 4444 MOV with FFmpeg.wasm. No server is required.
- **Cloud rendering** — sends the SRT and caption settings to a remote renderer
  API and downloads a transparent ProRes 4444 MOV.

### Configure cloud rendering

Set the renderer API base URL in `.env.local` (see `.env.example`):

```bash
NEXT_PUBLIC_RENDERER_API_URL=https://your-renderer.example.com
```

`NEXT_PUBLIC_*` variables are inlined into the browser bundle at build time, so
restart `npm run dev` after changing it. When the variable is unset, the cloud
mode is shown but disabled with a setup hint.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
