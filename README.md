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

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deployment

Pushes to `main` that pass CI are automatically built and published to
the `deploy` branch as a standalone Next.js server. See
[DEPLOY.md](DEPLOY.md) for full production setup instructions.

## Share from your phone

On Android Chrome, install the site as an app. Sharing images from the gallery to **PartFiles** uploads them to your account. Other platforms do not support Web Share Target.

## Clipboard extension

`extension/` is a Chrome, Brave and Firefox extension. It types the raw URL of your latest upload into the focused field on a keyboard shortcut (default `Cmd+Shift+V` on Mac, `Ctrl+Shift+V` elsewhere), and can upload images pasted into fields you configure. Build with `npm run ext:build`, then see [extension/README.md](extension/README.md).
