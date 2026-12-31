"""Explain which photos were used, which were not, and what to photograph next."""
import numpy as np

BLUR_RATIO = .25  # below this share of the set's median sharpness, call it blurry
SECTORS = 12


def linked_group(start, links):
    seen, queue = {start}, [start]
    while queue:
        for other in links.get(queue.pop(), {}):
            if other not in seen:
                seen.add(other)
                queue.append(other)
    return seen


def why_unused(photo, features, links, placed, unclear, median_sharpness):
    if photo.working in unclear:
        return 'Matches more than one part of the room, such as identical furniture, so its place is unclear.'
    if features < 100:
        return 'Too little visible detail, such as a blank wall or a very dark photo.'
    blurry = photo.sharpness < BLUR_RATIO*median_sharpness
    partners = links.get(photo.working, {})
    if not partners:
        return ('Looks blurry, and nothing in it matched another photo.' if blurry
                else 'Does not overlap enough with any other photo.')
    if not linked_group(photo.working, links) & placed:
        return 'Overlaps only with other photos that could not be placed.'
    return ('Looks blurry, so its position could not be worked out reliably.' if blurry
            else 'Overlaps with placed photos, but too weakly to work out its position.')


def photo_rows(photos, features, links, placed, unclear=frozenset()):
    """placed maps working names to {'points', 'errorPixels'}."""
    median = float(np.median([p.sharpness for p in photos]))
    rows = []
    for photo in photos:
        count = features.get(photo.working, 0)
        row = {'photo': photo.source, 'used': photo.working in placed,
               'matchedPhotos': len(links.get(photo.working, {})), 'sharpness': photo.sharpness}
        if row['used']:
            row.update(placed[photo.working])
        else:
            row['reason'] = why_unused(photo, count, links, set(placed), unclear, median)
        rows.append(row)
    return rows


def viewing_directions(cameras):
    """Which compass sectors around the room at least one placed photo looks into.

    cameras: (cam_to_world in viewer space, half field of view in radians).
    """
    covered = np.zeros(SECTORS, bool)
    for r, half in cameras:
        x, _, z = r[:, 2]
        if np.hypot(x, z) < .3:  # looking almost straight up or down
            continue
        heading = np.arctan2(x, -z)
        for k in range(SECTORS):
            middle = (k+.5)*2*np.pi/SECTORS
            if abs((heading-middle+np.pi) % (2*np.pi) - np.pi) <= half:
                covered[k] = True
    return covered


def summarize(rows, covered=None):
    used, total = sum(r['used'] for r in rows), len(rows)
    share = used/total
    verdict = 'good' if share >= .8 and used >= 12 else 'partial' if share >= .4 and used >= 5 else 'weak'
    advice = []
    if used < total:
        gaps, run = [], []
        for row in rows + [{'used': True, 'photo': ''}]:
            if row['used']:
                if run:
                    gaps.append(run)
                run = []
            else:
                run.append(row['photo'])
        for run in sorted(gaps, key=len, reverse=True)[:3]:
            where = run[0] if len(run) == 1 else f'{run[0]} to {run[-1]}'
            advice.append(f'Retake {where} with smaller steps, so each photo shares at least '
                          'two thirds of its view with the one before.')
    if total < 20:
        advice.append('Add photos. A room usually needs 20 to 40.')
    result = {'usedPhotos': used, 'totalPhotos': total, 'verdict': verdict, 'advice': advice}
    if covered is not None:
        percent = round(100*float(covered.mean()))
        result['directionsPhotographedPercent'] = percent
        # Registering many similar views does not mean the room is well covered.
        if percent < 40:
            result['verdict'] = 'weak'
        elif percent < 75 and result['verdict'] == 'good':
            result['verdict'] = 'partial'
        if percent < 75:
            advice.append(f'The placed photos look into {percent}% of the directions around the '
                          'room. The rest will be empty. Photograph from the opposite side too.')
    return result


def as_text(report):
    summary = report['summary']
    lines = [f"{summary['usedPhotos']} of {summary['totalPhotos']} photos were used "
             f"({summary['verdict']} coverage).", '']
    lines += [f"{name}: {value}" for name, value in report.get('scene', {}).items()]
    if 'splat' in report:
        lines += [f"Splat training: {report['splat']['status']}. {report['splat']['detail']}"]
    lines += ['', 'What would help:'] + [f'- {a}' for a in summary['advice']] if summary['advice'] else []
    lines += ['', 'Photos:']
    for row in report['photos']:
        lines.append(f"  used      {row['photo']}  ({row['points']} points)" if row['used']
                     else f"  not used  {row['photo']}  {row['reason']}")
    if report['skippedFiles']:
        lines += ['', 'Not photos, so ignored: ' + ', '.join(report['skippedFiles'])]
    return '\n'.join(lines) + '\n'
