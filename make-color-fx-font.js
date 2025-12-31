const fs = require("fs");
const { Font } = require("fonteditor-core");
const svg2contours = require('fonteditor-core/lib/ttf/svg/path2contours').default;

// ===== 配置 =====

const FAMILY = "ColorFxFont";
const OUTPUT = "ColorFx.ttf";
const unitsPerEm = 1000;

// 要生成的字形（可以继续加）
const GLYPHS = [
  {
    unicode: 0x41, // A
    name: "A",
    basePath: "M50 50 L450 950 L550 950 L950 50 Z",

    // 描边
    stroke: {
      color: "#222222ff",
      scale: 1.08         // “描边宽度”（越大越粗）
    },

    // 阴影
    shadow: {
      color: "#00000055",
      dx: 40,
      dy: -40
    },

    // 渐变（分片模拟，兼容 100% 系统）
    gradient: {
      from: "#ff4dd2",
      to: "#4dffff",
      steps: 32
    }
  }
];

// ====== 小工具 ======

function hexToRGBA(hex) {
  hex = hex.replace("#", "");
  if (hex.length === 6) hex += "ff";
  return {
    red: parseInt(hex.slice(0, 2), 16),
    green: parseInt(hex.slice(2, 4), 16),
    blue: parseInt(hex.slice(4, 6), 16),
    alpha: parseInt(hex.slice(6, 8), 16)
  };
}

function mix(a, b, t) {
  const ah = parseInt(a.slice(1), 16);
  const bh = parseInt(b.slice(1), 16);
  const r = (ah >> 16) + ((bh >> 16) - (ah >> 16)) * t;
  const g = ((ah >> 8 & 255)) + (((bh >> 8) & 255) - ((ah >> 8) & 255)) * t;
  const b2 = (ah & 255) + ((bh & 255) - (ah & 255)) * t;
  return `#${[r, g, b2].map(x => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
}

function svgToContours(path) {
  return svg2contours(path, {
    unitsPerEm,
    inflate: 1
  });
}

// ====== 生成字体对象 ======

function createFont() {
  const font = new Font();
  
  // Initialize font data structure properly
  const fontData = font.data;
  
  // Set font metadata
  fontData.name = {
    fontFamily: FAMILY,
    fontSubFamily: "Medium",
    uniqueSubFamily: `${FAMILY} 1.0 : Custom Font`,
    version: "Version 1.0 ; Custom Font",
    postScriptName: FAMILY,
    fullName: FAMILY
  };
  
  fontData.head.unitsPerEm = unitsPerEm;
  fontData.hhea.ascent = 800;
  fontData.hhea.descent = -200;
  
  // Initialize glyf array with .notdef glyph
  fontData.glyf = [
    {
      name: ".notdef",
      unicode: [],
      contours: [],
      advanceWidth: 600,
      xMin: 0,
      yMin: 0,
      xMax: 0,
      yMax: 0
    }
  ];

  const COLR = [];
  const palette = [];

  GLYPHS.forEach(g => {
    const baseContours = svgToContours(g.basePath);

    // ---- 阴影层 ----
    const shadowGlyphName = `${g.name}_shadow`;
    const shadowContours = baseContours.map(contour => 
      contour.map(pt => ({
        ...pt,
        x: pt.x + (g.shadow?.dx || 0),
        y: pt.y + (g.shadow?.dy || 0)
      }))
    );

    // Add shadow glyph to glyf array
    const shadowGlyph = {
      name: shadowGlyphName,
      contours: shadowContours,
      advanceWidth: 1000
    };
    
    // Calculate bounding box
    if (shadowContours.length > 0 && shadowContours[0].length > 0) {
      const allPoints = shadowContours.flat();
      shadowGlyph.xMin = Math.min(...allPoints.map(p => p.x));
      shadowGlyph.yMin = Math.min(...allPoints.map(p => p.y));
      shadowGlyph.xMax = Math.max(...allPoints.map(p => p.x));
      shadowGlyph.yMax = Math.max(...allPoints.map(p => p.y));
    } else {
      shadowGlyph.xMin = 0;
      shadowGlyph.yMin = 0;
      shadowGlyph.xMax = 0;
      shadowGlyph.yMax = 0;
    }
    
    font.data.glyf.push(shadowGlyph);

    const shadowColorIndex = palette.push(g.shadow.color) - 1;

    // ---- 描边层（放大轮廓） ----
    const strokeGlyphName = `${g.name}_stroke`;
    const strokeContours = baseContours.map(contour => 
      contour.map(pt => ({
        ...pt,
        x: pt.x * (g.stroke?.scale || 1),
        y: pt.y * (g.stroke?.scale || 1)
      }))
    );

    const strokeGlyph = {
      name: strokeGlyphName,
      contours: strokeContours,
      advanceWidth: 1000
    };
    
    // Calculate bounding box for stroke
    if (strokeContours.length > 0 && strokeContours[0].length > 0) {
      const allPoints = strokeContours.flat();
      strokeGlyph.xMin = Math.min(...allPoints.map(p => p.x));
      strokeGlyph.yMin = Math.min(...allPoints.map(p => p.y));
      strokeGlyph.xMax = Math.max(...allPoints.map(p => p.x));
      strokeGlyph.yMax = Math.max(...allPoints.map(p => p.y));
    } else {
      strokeGlyph.xMin = 0;
      strokeGlyph.yMin = 0;
      strokeGlyph.xMax = 0;
      strokeGlyph.yMax = 0;
    }
    
    font.data.glyf.push(strokeGlyph);

    const strokeColorIndex = palette.push(g.stroke.color) - 1;

    // ---- 渐变层（分片） ----
    const gradGlyphNames = [];
    const steps = g.gradient.steps;

    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const color = mix(g.gradient.from, g.gradient.to, t);

      const gn = `${g.name}_grad_${i}`;

      // Add gradient glyph to glyf array
      font.data.glyf.push({
        name: gn,
        contours: baseContours, // Use original contours
        advanceWidth: 1000,
        xMin: Math.min(...baseContours.flat().map(p => p.x)),
        yMin: Math.min(...baseContours.flat().map(p => p.y)),
        xMax: Math.max(...baseContours.flat().map(p => p.x)),
        yMax: Math.max(...baseContours.flat().map(p => p.y))
      });

      const colorIndex = palette.push(color) - 1;

      gradGlyphNames.push({ glyphName: gn, colorIndex });
    }

    // ---- 主字形（占位） ----
    // Add main glyph to glyf array
    fontData.glyf.push({
      name: g.name,
      unicode: [g.unicode],  // Array with single unicode value
      advanceWidth: 1000,
      contours: [],
      xMin: 0,
      yMin: 0,
      xMax: 0,
      yMax: 0
    });

    // ---- COLR 组合顺序 ----
    COLR.push({
      glyphName: g.name,
      layers: [
        { glyphName: shadowGlyphName, colorIndex: shadowColorIndex },
        { glyphName: strokeGlyphName, colorIndex: strokeColorIndex },
        ...gradGlyphNames
      ]
    });
  });

  // 写入彩色表
  fontData.COLR = { version: 0, ColorGlyphs: COLR };
  fontData.CPAL = {
    version: 0,
    numPaletteEntries: palette.length,
    palettes: [palette.map(hexToRGBA)]
  };

  return font;
}

// ====== 生成字体文件 ======

const font = createFont();
const buf = font.write({ type: "ttf" });
fs.writeFileSync(OUTPUT, Buffer.from(buf));

console.log("\n🎉 生成完成 ->", OUTPUT);
console.log("👉 双击安装（macOS）或 右键→安装（Windows）");
console.log("👉 选择字体：", FAMILY);

