export function projectRoutePoint(point, route, scrollTop, width, height, distance) {
  const factor = distance / (distance - point[2] * route.scale);
  return [width / 2 + (route.origin.x - width / 2 + point[0] * route.scale) * factor,
    height / 2 - (height / 2 - route.origin.y + scrollTop + point[1] * route.scale) * factor];
}

export function createRouteDebug(parent) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('ribbon-route-debug');
  svg.setAttribute('aria-hidden', 'true');
  parent.append(svg);
  let paths = [];
  let markers = [];

  return {
    update(track, parts, frames) {
      svg.replaceChildren();
      const entrance = { kind: 'entrance', points: Array.from({ length: 161 }, (_, i) =>
        track.sample(track.entryStart * (1 - i / 160))) };
      paths = [entrance, ...parts].map(part => {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('class', `route-guide route-guide-${part.kind}`);
        path.dataset.routeKind = part.kind;
        if (part.index !== undefined) path.dataset.scene = String(part.index + 1);
        svg.append(path);
        // Guides need fewer samples than the actual swept ribbon geometry.
        const stride = part.kind === 'scene' ? 6 : 2;
        const points = part.points.filter((_, i) => i % stride === 0 || i === part.points.length - 1);
        return { path, points };
      });
      markers = frames.map((frame, i) => {
        const circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('class', 'anchor-guide');
        circle.setAttribute('r', '3');
        circle.dataset.anchor = String(i + 1);
        svg.append(circle);
        return { circle, point: [...frame.center, 0] };
      });
    },
    render(route, scrollTop, width, height, distance, headerBottom, paperBottom) {
      if (document.documentElement.dataset.ribbonDebug !== 'true') return;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      svg.style.clipPath = `inset(${Math.max(0, headerBottom)}px 0 ${Math.max(0, height - paperBottom)}px 0)`;
      for (const { path, points } of paths) {
        path.setAttribute('d', points.map((point, i) => {
          const [x, y] = projectRoutePoint(point, route, scrollTop, width, height, distance);
          return `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`;
        }).join(' '));
      }
      for (const { circle, point } of markers) {
        const [x, y] = projectRoutePoint(point, route, scrollTop, width, height, distance);
        circle.setAttribute('cx', x);
        circle.setAttribute('cy', y);
      }
    },
    remove() { svg.remove(); },
  };
}
