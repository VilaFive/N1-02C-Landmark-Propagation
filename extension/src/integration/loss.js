const reasons = { edge: "ra biên", 'tracker-lost': "không khớp", 'fb-inconsistent': "thuận-ngược lệch", ambiguous: "mơ hồ", 'step-failed': "bước tracking lỗi", 'seed-outside': "Outside từ seed" };
function ranges(ids) {
    const result = [];
    ids.sort((a, b) => a - b);
    for (let i = 0; i < ids.length; i++) {
        const start = ids[i];
        let end = start;
        while (i + 1 < ids.length && ids[i + 1] === end + 1)
            end = ids[++i];
        result.push(start === end ? String(start) : `${start}–${end}`);
    }
    return result.join(',');
}
/** Exact IDs grouped by reason, never reclassifies lost as human Outside. */
export function describeLoss(draft) {
    if (!draft)
        return "";
    const groups = [], multiple = draft.faces.length > 1;
    let lost = 0, outside = 0;
    for (const face of draft.faces) {
        const grouped = new Map();
        for (const p of face.points)
            if (p.state === 'lost') {
                const reason = p.reason ?? 'tracker-lost';
                if (reason === 'seed-outside')
                    outside++;
                else
                    lost++;
                grouped.set(reason, [...(grouped.get(reason) ?? []), p.semanticId]);
            }
        for (const [reason, ids] of grouped)
            groups.push(`${multiple ? face.faceId + ' ' : ''}ID ${ranges(ids)}: ${reasons[reason]}`);
    }
    return `Mất dấu ${lost} điểm${outside ? `; Outside từ seed ${outside}` : ''}${groups.length ? ' · ' + groups.join('; ') : ''}`;
}
