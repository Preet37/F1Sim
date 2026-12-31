import type { Print } from './papers';

/** Two cues on the recording, two traces on the debrief sheet. Drawn large
 * enough for the player to read them over a shoulder on a small screen. */
export const steering: Print = {
  key: 'hairpin',
  draw(c) {
    const g = c.getContext('2d')!;
    g.fillStyle = '#fffdf3'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#142235'; g.fillRect(0, 0, c.width, 236);
    g.fillStyle = '#fffdf3'; g.font = 'bold 82px sans-serif';
    g.fillText('STEERING', 68, 113);
    g.font = 'bold 48px monospace'; g.fillText('SIM   /   HAIRPIN', 70, 185);
    g.fillStyle = '#d3d6d6';
    for (let x = 72; x <= 952; x += 55) g.fillRect(x, 376, 3, 550);
    for (let y = 376; y <= 926; y += 55) g.fillRect(72, y, 880, 3);
    g.lineJoin = 'round'; g.lineWidth = 17; g.font = 'bold 60px sans-serif';
    // The driver commits while Mara is still travelling straight.
    g.fillStyle = g.strokeStyle = '#172332';
    g.fillText('YOU', 80, 330);
    g.beginPath(); g.moveTo(72, 789); g.lineTo(240, 795); g.lineTo(346, 782);
    g.bezierCurveTo(438, 760, 450, 410, 562, 417); g.lineTo(678, 445);
    g.lineTo(700, 565); g.lineTo(745, 481); g.lineTo(917, 555); g.stroke();
    g.fillStyle = g.strokeStyle = '#1459cf';
    g.fillText('VENN', 339, 330);
    g.beginPath(); g.moveTo(72, 826); g.lineTo(380, 829); g.lineTo(633, 810);
    g.lineTo(690, 685); g.lineTo(725, 720); g.lineTo(917, 669); g.stroke();
    g.strokeStyle = g.fillStyle = '#c02717'; g.lineWidth = 10;
    g.setLineDash([25, 14]); g.beginPath(); g.moveTo(680, 357); g.lineTo(680, 972); g.stroke();
    g.setLineDash([]); g.fillText('IMPACT', 566, 1042);
    g.beginPath(); g.ellipse(395, 707, 85, 143, 0.41, 0, 6.65); g.stroke();
    g.fillStyle = '#777e83'; g.fillRect(72, 1260, 880, 4);
    g.fillRect(72, 1280, 360, 12); g.fillRect(820, 1280, 132, 12);
  },
};

function screen(title: string, draw: (g: CanvasRenderingContext2D) => void): Print {
  return { key: title, draw(c) {
    const g = c.getContext('2d')!;
    const bg = g.createLinearGradient(0, 0, 300, 1050);
    bg.addColorStop(0, '#173456'); bg.addColorStop(1, '#060d1a');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = 'bold 94px sans-serif';
    g.fillText(title, 256, 191);
    draw(g);
    g.fillStyle = '#c8d5df'; g.fillRect(161, 1035, 190, 10);
  } };
}

export const vennScreens: Record<string, Print> = {
  'clicks-foot': screen('Len', g => {
    for (let i = 0; i < 50; ++i) {
      const distance = Math.min(Math.abs(i - 14), Math.abs(i - 31));
      const h = 7 + Math.exp(-0.62 * distance) * 171;
      g.fillStyle = distance < 6 ? '#ffb33d' : '#b9ddff';
      g.fillRect(33 + i * 9, 447 - h, 6, 2 * h);
    }
    g.fillStyle = '#f5ffff'; g.fillRect(211, 705, 30, 105); g.fillRect(271, 705, 30, 105);
  }),
  'clicks-thumb': screen('LEN', g => {
    g.fillStyle = '#357ca8'; g.beginPath(); g.arc(256, 401, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f5ffff'; g.font = 'bold 106px sans-serif'; g.fillText('LV', 256, 438);
    g.fillStyle = '#16ce80'; g.beginPath(); g.arc(256, 761, 94, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 24; g.lineCap = 'round';
    g.beginPath(); g.arc(296, 722, 80, 1.52, 3.19); g.stroke();
    g.lineWidth = 37; g.beginPath(); g.moveTo(215, 724); g.lineTo(218, 736); g.moveTo(282, 800); g.lineTo(295, 802); g.stroke();
  }),
};

/** The result if there is no cup to bring along. */
export const runnerUp = screen('VENN', g => {
  g.fillStyle = '#77f4e5'; g.font = 'bold 210px sans-serif'; g.fillText('P2', 256, 515);
  for (let x = 0; x < 12; x++) {
    for (let y = 0; y < 3; y++) {
      g.fillStyle = (x + y) % 2 ? '#dde9fb' : '#07112a';
      g.fillRect(40 + x * 36, 634 + y * 36, 36, 36);
    }
  }
});
