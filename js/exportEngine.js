/* High-Resolution Wallpaper & Museum Poetic Postcard Exporter */
window.MoodCanvas = window.MoodCanvas || {};

(function (MC) {
  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
    const chars = Array.from(text || '');
    let line = '';
    let lineCount = 0;

    for (let i = 0; i < chars.length; i++) {
      const testLine = line + chars[i];
      if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
        lineCount++;
        if (lineCount >= maxLines) {
          ctx.fillText(line.slice(0, -1) + '…', x, y);
          return y + lineHeight;
        }
        ctx.fillText(line, x, y);
        line = chars[i];
        y += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  function formatDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}.${m}.${day}`;
  }

  function generateExportDataUrl(sourceCanvas, blueprint, style, options = {}) {
    const mode = options.mode || 'postcard';
    if (mode === 'wallpaper') {
      return sourceCanvas.toDataURL('image/png');
    }

    // Museum-style poetic postcard (1440 x 1080 crisp framing)
    const cardW = 1440;
    const cardH = 1080;
    const pad = 56;
    const artW = cardW - pad * 2;
    const artH = 710;

    const out = document.createElement('canvas');
    out.width = cardW;
    out.height = cardH;
    const ctx = out.getContext('2d');

    const isInk = false;
    // Deep obsidian museum card background
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, cardW, cardH);

    // Subtle gallery frame border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, cardW - 40, cardH - 40);

    // Draw cropped aspect-fill snapshot of the artwork
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, artW, artH, 16);
    ctx.clip();

    const srcRatio = sourceCanvas.width / sourceCanvas.height;
    const dstRatio = artW / artH;
    let sx = 0, sy = 0, sw = sourceCanvas.width, sh = sourceCanvas.height;
    if (srcRatio > dstRatio) {
      sw = sourceCanvas.height * dstRatio;
      sx = (sourceCanvas.width - sw) * 0.5;
    } else {
      sh = sourceCanvas.width / dstRatio;
      sy = (sourceCanvas.height - sh) * 0.5;
    }
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, pad, pad, artW, artH);
    ctx.restore();

    // Subtle artwork inner frame
    ctx.strokeStyle = isInk ? 'rgba(30, 28, 24, 0.16)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pad, pad, artW, artH, 16);
    ctx.stroke();

    // Typography section below artwork
    const textY = pad + artH + 54;
    const primaryText = isInk ? '#1f1d1a' : '#f4f6fc';
    const secondaryText = isInk ? 'rgba(46, 42, 36, 0.72)' : 'rgba(218, 226, 246, 0.72)';
    const mutedText = isInk ? 'rgba(66, 60, 52, 0.5)' : 'rgba(186, 198, 226, 0.48)';

    // Artwork Title
    ctx.fillStyle = primaryText;
    ctx.font = '600 44px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(blueprint.title || '心象时刻', pad, textY);

    // Mood tag beside title
    const titleWidth = ctx.measureText(blueprint.title || '心象时刻').width;
    ctx.fillStyle = mutedText;
    ctx.font = '400 20px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(`·  ${blueprint.moodLabel || '静谧'}`, pad + titleWidth + 22, textY - 4);

    // Palette dots
    const colors = isInk ? blueprint.palette.inkColors : blueprint.palette.colors;
    colors.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cardW - pad - 14 - (colors.length - 1 - idx) * 26, textY - 12, 8.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Poetic Inscription
    ctx.fillStyle = primaryText;
    ctx.font = '400 25px "Noto Serif SC", "Songti SC", Georgia, serif';
    let nextY = wrapText(ctx, blueprint.poem || '', pad, textY + 54, artW - 220, 38, 2);

    // Optional original user text snippet
    if (options.includeText && blueprint.inputText) {
      ctx.fillStyle = secondaryText;
      ctx.font = '300 18px "Noto Sans SC", "PingFang SC", sans-serif';
      wrapText(ctx, `「${blueprint.inputText}」`, pad, nextY + 14, artW - 240, 28, 2);
    }

    // Optional date & vermilion 「心象」 seal
    if (options.includeDate) {
      const sealSize = 54;
      const sealX = cardW - pad - sealSize;
      const sealY = cardH - pad - sealSize - 4;

      ctx.fillStyle = '#c83e37';
      ctx.beginPath();
      ctx.roundRect(sealX, sealY, sealSize, sealSize, 8);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 245, 240, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(sealX + 4, sealY + 4, sealSize - 8, sealSize - 8, 5);
      ctx.stroke();

      ctx.fillStyle = '#fff6f0';
      ctx.font = '700 22px "Noto Serif SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('心', sealX + sealSize / 2, sealY + sealSize * 0.34);
      ctx.fillText('象', sealX + sealSize / 2, sealY + sealSize * 0.7);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      // Date text next to seal
      ctx.fillStyle = mutedText;
      ctx.font = '400 17px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`MOOD CANVAS · ${formatDate()}`, sealX - 18, sealY + sealSize - 8);
      ctx.textAlign = 'left';
    }

    return out.toDataURL('image/png');
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  MC.ExportEngine = {
    generateExportDataUrl,
    downloadDataUrl,
  };
})(window.MoodCanvas);
