import { describe, expect, it } from "vitest";
import { imageSizeProblem, sniffImage } from "../server/image";
import { fakeJpeg, fakePng } from "./helpers";

describe("sniffImage", () => {
  it("reads PNG size", () => expect(sniffImage(fakePng(640, 480))).toMatchObject({ type: "png", width: 640, height: 480 }));
  it("reads JPEG size past other segments", () => expect(sniffImage(fakeJpeg(1024, 768))).toMatchObject({ type: "jpeg", width: 1024, height: 768 }));
  it("rejects other things", () => {
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)></svg>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("GIF89a......................."))).toBeNull();
    expect(sniffImage(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
  it("size rules", () => {
    expect(imageSizeProblem(sniffImage(fakePng(800, 600))!)).toBeNull();
    expect(imageSizeProblem(sniffImage(fakePng(50, 50))!)).toMatch(/too small/);
    expect(imageSizeProblem(sniffImage(fakePng(5000, 800))!)).toMatch(/too large/);
    expect(imageSizeProblem(sniffImage(fakePng(3000, 300))!)).toMatch(/narrow/);
  });
});
