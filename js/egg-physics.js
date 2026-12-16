// Keep the collision outline in step with the four SVG egg shells (200 × 252).
const curves = [
  [[100, 8], [58, 8], [20, 77], [12, 146]],
  [[12, 146], [5, 204], [39, 244], [100, 244]],
  [[100, 244], [161, 244], [195, 204], [188, 146]],
  [[188, 146], [180, 77], [142, 8], [100, 8]],
];

export const PHYSICS_STEP = 1000 / 60;
export const FLOOR_HEIGHT = 8;

export function eggVertices(width) {
  const scale = width / 200;
  return curves.flatMap(points => Array.from({ length: 12 }, (_, i) => {
    const t = i / 12;
    const u = 1 - t;
    return {
      x: scale * (u ** 3 * points[0][0] + 3 * u ** 2 * t * points[1][0] + 3 * u * t ** 2 * points[2][0] + t ** 3 * points[3][0]),
      y: scale * (u ** 3 * points[0][1] + 3 * u ** 2 * t * points[1][1] + 3 * u * t ** 2 * points[2][1] + t ** 3 * points[3][1]),
    };
  }));
}

export function createEgg(Matter, width, x, y) {
  const vertices = eggVertices(width);
  const origin = Matter.Vertices.centre(vertices);
  const body = Matter.Bodies.fromVertices(x, y, vertices, {
    restitution: .24,
    friction: .42,
    frictionStatic: .7,
    frictionAir: .008,
    sleepThreshold: 45,
  });
  return { body, origin, width, height: width * 252 / 200 };
}

export function createWalls(Matter, width, height) {
  const options = { isStatic: true, friction: .55, restitution: .15 };
  return [
    Matter.Bodies.rectangle(width / 2, height + 50 - FLOOR_HEIGHT, width + 200, 100, options),
    Matter.Bodies.rectangle(-50, height / 2, 100, height + 200, options),
    Matter.Bodies.rectangle(width + 50, height / 2, 100, height + 200, options),
    Matter.Bodies.rectangle(width / 2, -50, width + 200, 100, options),
  ];
}

// Bound throw speeds and recover from extreme pointer jumps before tunnelling.
export function containEgg(Matter, body, width, height) {
  const velocity = Matter.Body.getVelocity(body);
  const speed = Math.hypot(velocity.x, velocity.y);
  if (speed > 24) Matter.Body.setVelocity(body, { x: velocity.x * 24 / speed, y: velocity.y * 24 / speed });
  const spin = Matter.Body.getAngularVelocity(body);
  if (Math.abs(spin) > .3) Matter.Body.setAngularVelocity(body, Math.sign(spin) * .3);
  const { min, max } = Matter.Bounds.create(body.vertices);
  const dx = min.x < 0 ? -min.x : max.x > width ? width - max.x : 0;
  const floor = height - FLOOR_HEIGHT;
  const dy = min.y < 0 ? -min.y : max.y > floor ? floor - max.y : 0;
  if (dx || dy) {
    Matter.Body.translate(body, { x: dx, y: dy });
    const bounded = Matter.Body.getVelocity(body);
    if (dx && bounded.x * dx < 0) bounded.x *= -.24;
    if (dy && bounded.y * dy < 0) bounded.y *= -.24;
    Matter.Body.setVelocity(body, bounded);
  }
}

export function grabEgg(Matter, body, point) {
  Matter.Sleeping.set(body, false);
  return Matter.Constraint.create({
    pointA: { ...point },
    bodyB: body,
    pointB: { x: point.x - body.position.x, y: point.y - body.position.y },
    length: 0,
    stiffness: .16,
    damping: .12,
  });
}
