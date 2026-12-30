import { seeded } from './motion';
import type { Print } from './papers';

type Pen = CanvasRenderingContext2D;
function wash(g: Pen, y: number, h: number, ...colours: string[]): CanvasGradient {
  const fill = g.createLinearGradient(0, y, 0, y + h);
  colours.forEach((c, i) => fill.addColorStop(i / (colours.length - 1), c));
  return fill;
}

function photo(key: string, draw: (g: Pen) => void): Print {
  return { key, draw(canvas) {
    const g = canvas.getContext('2d')!, random = seeded(key);
    g.save();
    g.scale(canvas.width / 512, canvas.height / 1080);
    g.fillStyle = wash(g, 0, 360, '#709bb9', '#e8f6ff', '#fff1cf');
    g.fillRect(0, 0, 512, 1080);
    // Pit roof and glazing, behind the subject and out of focus.
    g.filter = 'blur(8px)';
    g.fillStyle = '#213746'; g.fillRect(-12, 236, 550, 188);
    g.fillStyle = '#c2ccd1'; g.fillRect(-12, 215, 550, 32);
    for (let x = -6; x < 520; x += 96) {
      g.fillStyle = '#819598'; g.fillRect(x, 265, 85, 145);
      g.fillStyle = '#fefdea'; g.fillRect(x + 7, 280, 51, 8);
    }
    g.filter = 'none';
    g.save(); draw(g); g.restore();
    const shade = g.createRadialGradient(245, 505, 160, 245, 505, 620);
    shade.addColorStop(0, '#55332900'); shade.addColorStop(1, '#0b131d80');
    g.fillStyle = shade; g.fillRect(0, 0, 512, 1080);
    g.fillStyle = '#ffffff30';
    for (let i = 0; i < 8500; i++) g.fillRect(random() * 512, random() * 1080, 1, 1);
    g.restore();
  } };
}

/** Close enough to get all three stickers in. Seen from the tyre, looking
 * down over a curved roof, the rubber door seal, glass and roll cage. */
export const roof = photo('three names', (g) => {
  g.translate(256, 490); g.rotate(-0.11);
  g.fillStyle = wash(g, -270, 440, '#023640', '#52c2bd', '#08666b', '#003031');
  g.beginPath(); g.moveTo(-370, -130); g.quadraticCurveTo(0, -355, 370, -236);
  g.lineTo(370, 800); g.lineTo(-370, 800); g.fill();
  g.fillStyle = '#fff0a3'; g.fillRect(-340, -175, 680, 9);
  g.fillStyle = '#062529'; g.fillRect(-245, -153, 490, 308);
  g.fillStyle = '#003c43'; g.fillRect(-238, -146, 476, 294);
  g.font = 'italic 900 89px sans-serif'; g.textBaseline = 'middle';
  for (const [i, name] of ['VIDAL', 'HALE', 'DUFFY'].entries()) {
    const y = -100 + i * 101;
    g.fillStyle = '#fffdf3'; g.fillText(name, -111, y + 4, 332);
    g.fillRect(-216, y - 30, 87, 60);
    if (i === 1) {
      g.fillStyle = '#ce2532'; g.fillRect(-180, y - 30, 15, 60); g.fillRect(-216, y - 7, 87, 14);
    } else {
      g.fillStyle = i ? '#00b56d' : '#1857be'; g.fillRect(-216, y - 30, 29, 60);
      g.fillStyle = i ? '#ff8029' : '#ef3842'; g.fillRect(-158, y - 30, 29, 60);
    }
  }
  g.fillStyle = '#ffb020'; g.fillRect(-340, 177, 680, 13);
  g.fillStyle = wash(g, 198, 40, '#0e1319', '#36444e', '#081018'); g.fillRect(-340, 198, 680, 540);
  g.fillStyle = wash(g, 235, 325, '#263441', '#71828f', '#101827'); g.fillRect(-340, 235, 680, 412);
  g.rotate(0.58);
  g.fillStyle = '#091722'; g.fillRect(233, 55, 96, 740);
  g.fillStyle = '#cddadf99'; g.fillRect(243, 55, 25, 740);
  g.fillStyle = '#d0f2ff25'; g.fillRect(48, 263, 136, 468);
});

/** A pit board improvised from a pair of zeroes, two eights and a hand.
 * The tape is deliberately a slightly different black from the cards. */
export const board = photo('ten laps', (g) => {
  g.fillStyle = wash(g, 392, 688, '#938e85', '#d8cdb8', '#393e46'); g.fillRect(0, 392, 512, 688);
  g.fillStyle = '#fffff1'; g.fillRect(0, 392, 512, 22);
  g.fillStyle = '#8a2c1c'; g.fillRect(0, 810, 512, 89);
  g.fillStyle = '#24323b'; g.fillRect(0, 902, 512, 178);
  g.translate(256, 498); g.rotate(0.085);
  g.fillStyle = '#172b33'; g.fillRect(-245, -145, 490, 290);
  g.fillStyle = wash(g, -137, 271, '#cad4d4', '#606664', '#dedcc2'); g.fillRect(-239, -137, 478, 274);
  g.fillStyle = '#101411'; g.fillRect(-232, -121, 464, 242);
  for (let i = 0; i < 4; i++) {
    g.save(); g.translate(-225 + 93 * i, 0); g.rotate(i % 2 ? -0.034 : 0.02);
    g.fillStyle = '#242725'; g.fillRect(0, -94, 89, 188);
    g.fillStyle = '#efff3f';
    for (const x of [7, 60]) g.fillRect(x, -81, 22, 162);
    for (const y of [-81, 59]) g.fillRect(7, y, 75, 22);
    if (i >= 2) g.fillRect(7, -11, 75, 22);
    g.fillStyle = '#090d0f';
    if (i === 1) g.fillRect(1, -91, 85, 35);
    if (i >= 2) {
      g.rotate(i === 2 ? 0.05 : -0.03);
      g.fillRect(56, -87, 35, 173); g.fillRect(26, 50, 63, 39);
    }
    g.restore();
  }
  // Two fingers sticking up over the last slot, the wrist making the stem.
  g.strokeStyle = '#ffc184'; g.lineCap = 'round'; g.lineWidth = 28;
  for (const x of [148, 235]) {
    g.beginPath(); g.moveTo(191, -71); g.lineTo(x, -185); g.stroke();
  }
  g.fillStyle = wash(g, -100, 216, '#ef985d', '#ffbd85', '#c27750');
  g.beginPath(); g.roundRect(158, -102, 67, 93, 22); g.fill(); g.fillRect(169, -35, 45, 123);
  g.fillStyle = '#135258'; g.fillRect(161, 59, 62, 56);
  g.fillStyle = '#ffa62d'; g.fillRect(161, 65, 62, 11);
});
