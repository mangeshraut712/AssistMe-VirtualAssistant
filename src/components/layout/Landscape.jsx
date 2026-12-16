// Layered shoreline. The two groups of pines share a silhouette but vary in scale.
function Pines({ start, count, slope }) {
    return Array.from({ length: count }, (_, i) => {
        const x = start + 8 * i;
        const y = 151 + i * slope;
        const scale = 0.4 + 0.24 * Math.sin(i * 17) + (Math.abs(x - 600) / 600) ** 7;
        return <use key={i} href="#pine" transform={`translate(${x},${y}) scale(${scale})`} />;
    });
}

export default function Landscape() {
    return (
        <div className="landscape" aria-hidden="true">
            <svg width="100%" height="100%" viewBox="0 0 1200 210" preserveAspectRatio="none">
                <defs>
                    <linearGradient id="lake" x2="0" y2="1">
                        <stop stopColor="var(--hills)" stopOpacity=".35" />
                        <stop offset="1" stopColor="var(--hills)" />
                    </linearGradient>
                    <path
                        id="pine"
                        d="M0-90L-5-69L-2-70L-10-55L-5-57L-13-40L-7-43L-16-25L-8-27L-18-10L-2-13V5H2V-13L18-10L8-27L16-25L7-43L13-40L5-57L10-55L2-70L5-69Z"
                    />
                </defs>

                <path
                    fill="var(--hills)"
                    opacity=".4"
                    d="M0 60L180 110L255 78L320 94L444 35L493 65L519 62L588 99L640 87L755 125L920 76L1010 95L1200 42V150H0Z"
                />
                <path
                    fill="var(--hills)"
                    opacity=".7"
                    d="M0 75L210 98L285 76L309 88L356 83L407 97L455 89L541 118L620 125L810 97L843 102L965 44L1050 71L1200 7V151H0Z"
                />
                <path
                    fill="var(--hills)"
                    d="M0 0L100 25L177 73L240 85L292 108L378 114L515 133L587 130L675 111L744 117L919 88L1080 74L1200 10V148H0Z"
                />
                <path fill="url(#lake)" d="M0 148H1200V210H0Z" />
                <path
                    fill="var(--forest)"
                    opacity=".7"
                    d="M0 54Q148 68 222 105T545 148H0ZM1200 31Q1055 89 982 89T729 148H1200Z"
                />
                <path
                    fill="none"
                    stroke="var(--pine)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    d="M573 47q8-1 13 5q3-9 11-10M613 26q6 1 8 6q4-5 9-4M651 61q6-1 10 3q2-6 8-7"
                />
                <path
                    fill="none"
                    stroke="var(--sky)"
                    strokeWidth="2"
                    d="M450 156H620M638 156H701M552 162H718M500 175H639M701 169H830M300 185H500M551 192H770M640 181H680"
                />
                <g fill="var(--forest)">
                    <Pines start={0} count={40} slope={0.07} />
                    <Pines start={896} count={40} slope={-0.1} />
                    <path d="M0 135Q320 150 447 162L0 191ZM1200 120Q1000 144 809 163L1200 179Z" />
                </g>
                <g fill="var(--pine)">
                    <use href="#pine" transform="translate(28 185) scale(1.85)" />
                    <use href="#pine" transform="translate(76 185) scale(1.35)" />
                    <use href="#pine" transform="translate(113 186)" />
                    <use href="#pine" transform="translate(165 190) scale(.85)" />
                    <use href="#pine" transform="translate(1150 182) scale(1.85)" />
                    <use href="#pine" transform="translate(1189 181) scale(1.4)" />
                    <use href="#pine" transform="translate(1099 186) scale(1.2)" />
                    <use href="#pine" transform="translate(1010 190) scale(.8)" />
                    <path d="M0 143Q142 183 277 185L481 210H0ZM1200 147Q1060 178 991 182T765 210H1200Z" />
                </g>
            </svg>
        </div>
    );
}
