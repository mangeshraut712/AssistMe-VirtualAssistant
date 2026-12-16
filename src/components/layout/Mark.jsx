export default function Mark({ size = 32 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" fill="currentColor">
            {Array.from({ length: 12 }, (_, i) => (
                <path
                    key={i}
                    transform={`rotate(${i * 30} 32 32)`}
                    d="M32 24C23 15 28 4 32 1C36 4 41 15 32 24Z"
                />
            ))}
            <circle cx="32" cy="32" r="5" />
        </svg>
    );
}
