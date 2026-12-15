function thumb(canvas, type) {
  let c = canvas.getContext("2d"),
    i = type % 5;
  function r(x, y, w, h, t) {
    c.fillStyle = t;
    c.fillRect(x, y, w, h);
  }
  function spark(x, y, t, s) {
    r(x - s, y, 1 + 2 * s, 1, t);
    r(x, y - s - 1, 1, 3 + 2 * s, t);
    if (s > 2) r(x - 1, y - 1, 3, 3, t);
  }
  let [bg, a, b, o] = [
    ["#e0d7ff", "#a894ff", "#7754de", "#412185"],
    ["#ffe4bf", "#ffa85f", "#d56339", "#7d3c30"],
    ["#c9f4ec", "#66d7c7", "#2c9489", "#165465"],
    ["#d6e9ff", "#7caff8", "#4780eb", "#263682"],
    ["#ffe0ed", "#f495bd", "#d45c96", "#7f376f"],
  ][i];
  let white = "#fffcf2",
    g = c.createLinearGradient(0, 0, 0, 48);
  g.addColorStop(0, bg);
  g.addColorStop(1, a);
  r(0, 0, 64, 48, g);
  for (let j = 0; j < 36; j++)
    r((j * 13) % 64, (j * j * 3) % 47, 1, 1, "#ffffff95");
  for (let [x, y] of [
    [9, 17],
    [51, 9],
    [54, 29],
    [15, 6],
    [6, 31],
  ])
    spark(x, y, white, (x % 3) + 1);
  r(12, 37, 40, 2, "#432c7e30");
  r(17, 39, 29, 1, "#432c7e30");
  if (i === 0 || i === 4) {
    function book(x, y, v, z) {
      r(x + 1, y, 26, 10, o);
      r(x, y + 1, 26, 8, o);
      r(x + 1, y + 1, 25, 8, v);
      r(x + 2, y + 1, 23, 1, white);
      r(x + 1, y + 7, 24, 2, z);
      r(x + 7, y + 2, 20, 6, o);
      r(x + 8, y + 3, 18, 4, "#f5c8aa");
      r(x + 8, y + 3, 18, 2, white);
      r(x + 4, y + 2, 1, 5, z);
    }
    book(17, 28, b, o);
    book(20, 20, "#f996b3", "#d14c7a");
    book(16, 12, a, b);
    r(35, 15, 4, 9, o);
    r(36, 15, 2, 8, "#ff9738");
    r(36, 15, 2, 5, "#ffdb4b");
    spark(43, 11, o, 5);
    spark(43, 11, "#ffcf40", 4);
    spark(43, 11, "#ffffc6", 2);
    spark(21, 7, white, 1);
  } else if (i === 1) {
    r(41, 17, 9, 12, o);
    r(41, 16, 7, 14, o);
    r(41, 18, 7, 10, white);
    r(41, 20, 5, 6, a);
    r(17, 14, 26, 15, o);
    r(18, 13, 24, 18, o);
    r(20, 30, 20, 3, o);
    r(19, 15, 22, 13, white);
    r(20, 26, 20, 4, "#ffd38e");
    r(22, 29, 16, 2, "#f79753");
    r(19, 14, 22, 4, "#ffdda0");
    r(20, 15, 20, 2, o);
    r(38, 18, 3, 10, "#ffdda4");
    r(26, 21, 3, 3, b);
    r(30, 21, 3, 3, b);
    r(27, 22, 5, 3, b);
    r(28, 25, 3, 1, b);
    r(29, 26, 1, 1, b);
    r(13, 33, 34, 3, o);
    r(16, 36, 28, 2, o);
    r(15, 33, 30, 2, white);
    for (let x of [25, 32])
      for (let j = 0; j < 9; j++)
        r(x + Math.round(Math.sin(j * 0.65) * 2), 4 + j, 2, 1, white);
  } else {
    r(14, 10, 35, 24, o);
    r(15, 9, 33, 26, o);
    r(16, 11, 31, 21, white);
    r(17, 12, 29, 19, a);
    r(18, 16, 27, 14, o);
    for (let j = 0; j < 3; j++) r(19 + j * 3, 13, 2, 1, white);
    for (let j = -3; j <= 3; j++) {
      r(22 + Math.abs(j), 23 + j, 2, 1, a);
      r(38 - Math.abs(j), 23 + j, 2, 1, a);
      r(30 - Math.floor(j * 0.5), 23 + j, 2, 1, white);
    }
    r(11, 34, 41, 3, o);
    r(13, 36, 37, 2, o);
    r(13, 34, 37, 2, white);
    r(28, 34, 7, 1, b);
    spark(46, 14, "#fff888", 3);
  }
}

export { thumb };
