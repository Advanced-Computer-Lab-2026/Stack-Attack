// WelcomeBackdrop.jsx — the welcome page's background, behind every page
// Owner: Whole team (shared)
//
// Warm paper, a gold dot grid that fades out, a soft gold → red wash at the
// top and two blurred light bars in the top-left corner. Used when
// config/look.js is 'welcome'.

export default function WelcomeBackdrop() {
  return (
    <div className="welcome-backdrop" aria-hidden="true">
      <svg width="358" height="483" viewBox="0 0 358 483" fill="none" className="welcome-bars">
        <g filter="url(#wb_blur_a)">
          <rect x="-86.9961" y="-33.114" width="72" height="541" rx="36" transform="rotate(-30.8182 -86.9961 -33.114)" fill="url(#wb_grad_a)" />
        </g>
        <g filter="url(#wb_blur_b)">
          <rect x="-17" y="-135.113" width="50.0937" height="541" rx="25.0469" transform="rotate(-30.8182 -17 -135.113)" fill="url(#wb_grad_b)" />
        </g>
        <defs>
          <filter id="wb_blur_a" x="-137.641" y="-120.646" width="440.285" height="602.787" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation="32" />
          </filter>
          <filter id="wb_blur_b" x="-71.707" y="-215.486" width="429.598" height="599.69" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation="32" />
          </filter>
          <linearGradient id="wb_grad_a" x1="-50.9961" y1="-33.114" x2="-50.9961" y2="507.886" gradientUnits="userSpaceOnUse">
            <stop stopColor="#e86a6e" />
            <stop offset="1" stopColor="#fbe9e9" />
          </linearGradient>
          <linearGradient id="wb_grad_b" x1="8.04686" y1="-135.113" x2="8.04686" y2="405.887" gradientUnits="userSpaceOnUse">
            <stop stopColor="#e3a821" />
            <stop offset="1" stopColor="#fbf1d9" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
