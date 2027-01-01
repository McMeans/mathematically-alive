// The home-screen icon for iPhones and iPads (they don't use the SVG favicon): the header's mint ball with a
// near-black pulse, on the header's near-black.
import { ImageResponse } from "next/og";
import { logoSvg } from "./Logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const mark = `data:image/svg+xml;base64,${Buffer.from(logoSvg("#2EDBA0", "#091410", 12)).toString("base64")}`;

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: "#131C19" }}>
        <img src={mark} width={150} height={150} alt="" />
      </div>
    ),
    size,
  );
}
