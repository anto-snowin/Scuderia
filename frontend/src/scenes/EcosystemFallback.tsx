export function EcosystemFallback({ className = "" }: { className?: string }) {
  const nodes = [
    { x: 50, y: 12, label: "RESEARCH" },
    { x: 84, y: 31, label: "ARCHITECT" },
    { x: 84, y: 69, label: "EXECUTE" },
    { x: 50, y: 88, label: "VERIFY" },
    { x: 16, y: 69, label: "REVIEW" },
    { x: 16, y: 31, label: "PLAN" },
  ];

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${className}`}
      aria-label="Scuderia multi-agent coordination ecosystem schematic"
    >
      <svg
        viewBox="0 0 100 100"
        className="h-full max-h-[540px] w-full max-w-[540px] opacity-90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e10600" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#e10600" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#070708" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="50" cy="50" r="46" fill="url(#coreGlow)" />
        <circle
          cx="50"
          cy="50"
          r="38"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="0.3"
          strokeDasharray="1.5 1.5"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="42"
          ry="18"
          transform="rotate(-22 50 50)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="0.3"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="42"
          ry="18"
          transform="rotate(28 50 50)"
          stroke="rgba(225,6,0,0.32)"
          strokeWidth="0.35"
        />

        {nodes.map((node) => (
          <line
            key={node.label}
            x1="50"
            y1="50"
            x2={node.x}
            y2={node.y}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="0.3"
          />
        ))}

        {/* Central core */}
        <polygon
          points="50,39 59.5,44.5 59.5,55.5 50,61 40.5,55.5 40.5,44.5"
          fill="#111317"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="0.4"
        />
        <circle cx="50" cy="50" r="4.5" fill="#e10600" />
        <circle cx="50" cy="50" r="7.5" stroke="#e10600" strokeOpacity="0.45" strokeWidth="0.35" />

        {nodes.map((node) => (
          <g key={node.label}>
            <polygon
              points={`${node.x},${node.y - 3} ${node.x + 2.6},${node.y} ${node.x},${node.y + 3} ${node.x - 2.6},${node.y}`}
              fill="#171a20"
              stroke="rgba(245,243,239,0.7)"
              strokeWidth="0.35"
            />
            <circle cx={node.x} cy={node.y} r="0.8" fill="#e10600" />
          </g>
        ))}
      </svg>
    </div>
  );
}
