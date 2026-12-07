import QRCode from "qrcode";

/**
 * The link that opens WhatsApp with the message already written, as a
 * picture: a plain black-on-white PNG a phone camera reads at arm's length
 * from a laptop screen. On a phone the person taps the link itself; the
 * picture is for when the chat is on another screen.
 */
export const QR_IMAGE_WIDTH_PX = 320;

export async function linkQr(waLink: string): Promise<Buffer> {
  return QRCode.toBuffer(waLink, {
    type: "png",
    width: QR_IMAGE_WIDTH_PX,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}
