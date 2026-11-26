import CoreGraphics
import CoreText
import Foundation
import ImageIO

enum ReportError: Error {
    case arguments, missingSummary, imageWrite
}

func color(_ hex: UInt32) -> CGColor {
    CGColor(red: CGFloat((hex >> 16) & 255) / 255,
            green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}

func render(title: String, input: URL, output: URL) throws {
    let raw = try String(contentsOf: input, encoding: .utf8)
    let lines = raw.replacingOccurrences(of: "\u{001B}\\[[0-9;]*m", with: "", options: .regularExpression)
        .components(separatedBy: .newlines)
    guard let summary = lines.firstIndex(where: { $0.hasPrefix("ℹ tests ") }) else {
        throw ReportError.missingSummary
    }
    let checks = lines[..<summary].filter { $0.hasPrefix("✔ ") || $0.hasPrefix("✖ ") }
    let measures = lines[..<summary].filter { $0.hasPrefix("ℹ /") }.map { String($0.dropFirst(2)) }
    let coverage = lines.filter { $0.hasPrefix("ℹ    ") && $0.contains(".js |") }
        .map { line in
            let fields = line.dropFirst(2).split(separator: "|", omittingEmptySubsequences: false)
                .map { $0.trimmingCharacters(in: .whitespaces) }
            return "\(fields[0])  |  lines \(fields[1])%  |  branches \(fields[2])%  |  functions \(fields[3])%"
        }
    let errors = lines[summary...].compactMap { line -> String? in
        let text = line.trimmingCharacters(in: .whitespaces)
        if let marker = text.range(of: "AssertionError [ERR_ASSERTION]: ") {
            return String(text[marker.upperBound...])
        }
        if text.contains(" !== ") { return text + "  (actual !== expected)" }
        return nil
    }
    let totals = ["tests", "pass", "fail"].compactMap { field in
        lines[summary...].first { $0.hasPrefix("ℹ \(field) ") }?.dropFirst(2)
    }.joined(separator: "   |   ")

    let extra = measures + coverage
    let width = 1180
    let height = 156 + checks.count * 31 + (extra.isEmpty ? 0 : 40 + extra.count * 25)
        + (errors.isEmpty ? 0 : 40 + errors.count * 25)
    guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                  bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
        throw ReportError.imageWrite
    }
    func box(x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat, fill: UInt32) {
        context.setFillColor(color(fill))
        context.fill(CGRect(x: x, y: CGFloat(height) - y - h, width: w, height: h))
    }
    func text(_ value: String, x: CGFloat, y: CGFloat, size: CGFloat = 15,
              fill: UInt32 = 0xE8EFFA, bold: Bool = false) {
        let font = CTFontCreateWithName((bold ? "Menlo-Bold" : "Menlo-Regular") as CFString, size, nil)
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: value, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): font,
            NSAttributedString.Key(kCTForegroundColorAttributeName as String): color(fill),
        ]))
        context.textPosition = CGPoint(x: x, y: CGFloat(height) - y)
        CTLineDraw(line, context)
    }

    box(x: 0, y: 0, w: CGFloat(width), h: CGFloat(height), fill: 0x111927)
    text(title, x: 44, y: 57, size: 30, bold: true)
    box(x: 44, y: 78, w: 1092, h: 39, fill: 0x1E2B43)
    text(totals, x: 60, y: 104, size: 17, fill: 0xC5D5F4, bold: true)
    var y: CGFloat = 147
    for (index, check) in checks.enumerated() {
        let passed = check.hasPrefix("✔")
        if index.isMultiple(of: 2) { box(x: 44, y: y - 20, w: 1092, h: 28, fill: 0x172237) }
        text(passed ? "PASS" : "FAIL", x: 57, y: y, fill: passed ? 0x7CE4AD : 0xFFADAA, bold: true)
        text(String(check.dropFirst(2)), x: 120, y: y)
        y += 31
    }
    if !extra.isEmpty {
        y += 15
        text(coverage.isEmpty ? "LOCAL LATENCY" : "CONTROLLER COVERAGE", x: 44, y: y, fill: 0x91BFFF, bold: true)
        for entry in extra {
            y += 25
            text(entry, x: 44, y: y)
        }
        y += 25
    }
    if !errors.isEmpty {
        y += 15
        text("FAILURE DETAILS", x: 44, y: y, fill: 0xFFADAA, bold: true)
        for entry in errors {
            y += 25
            text(entry, x: 44, y: y)
        }
    }

    guard let image = context.makeImage(),
          let target = CGImageDestinationCreateWithURL(output as CFURL, "public.png" as CFString, 1, nil) else {
        throw ReportError.imageWrite
    }
    CGImageDestinationAddImage(target, image, nil)
    guard CGImageDestinationFinalize(target) else { throw ReportError.imageWrite }
}

let args = CommandLine.arguments
guard args.count == 4 else { throw ReportError.arguments }
try render(title: args[1], input: URL(fileURLWithPath: args[2]), output: URL(fileURLWithPath: args[3]))
