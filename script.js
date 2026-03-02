let files = [
    "project/sunfuyeah/hkg.json",
    "project/sunfuyeah/1.json",
    "project/sunfuyeah/2.json",
    "project/sunfuyeah/3.json",
    "project/sunfuyeah/4.json",
    "project/sunfuyeah/5.json",
    "project/sunfuyeah/6.json",
    "project/sunfuyeah/7.json",
    "project/sunfuyeah/8.json",
    "project/sunfuyeah/9.json",
    "project/sunfuyeah/10.json"
];

let groups = [
    [1,2,3,4,5,6,7,8,9,10],
    [1],
    [2,3,4],
    [5],
    [6,7,8],
    [9,10]
]

const q = d3.queue();

files.forEach(f => q.defer(d3.json, f));

q.awaitAll((err, data) => {
  if (err) throw err;

  let extent = data[0];
  let extentf = topojson.feature(extent, extent.objects.extent);


    let sel = d3.select(".map").html("")
    let width = sel.node().getBoundingClientRect().width;
    let height = width*0.7;
    
    let svg = sel.append("svg")
        .attr("width", width)
        .attr("height", height);


    let projection = d3.geoIdentity()
        .reflectY(true)
        .fitSize([width, height], extentf);

    let path = d3.geoPath().projection(projection);

    const N = 100;

    svg.append("path")
        .attr("d", path(extentf))

    groups.forEach((group) => {

        let joinedLines = [];

        group.forEach((d) => {

            let feature = topojson.feature(data[d], data[d].objects[d]);
            let pathf = path(topojson.feature(data[d], data[d].objects[d]));

            // Normalize to an array of LineStrings (each is an array of coords)
            let lines = [];
            if (feature.type === "FeatureCollection") {
                feature.features.forEach(f => {
                    if (f.geometry.type === "LineString") lines.push(f.geometry.coordinates);
                    if (f.geometry.type === "MultiLineString") lines.push(...f.geometry.coordinates);
                });
            } else {
                if (feature.geometry.type === "LineString") lines.push(feature.geometry.coordinates);
                if (feature.geometry.type === "MultiLineString") lines.push(...feature.geometry.coordinates);
            }

            lines.forEach(coords => {
                const poly = coords.map(c => projectPoint(path, c)); // [[x,y],...]
                if (poly.length > 1) joinedLines.push(poly);
            });

        })
        
        let pts = joinedLines;
        const dists = [0];
        for (let i = 1; i < joinedLines.length; ++i) {
            const dx = pts[i][0] - pts[i-1][0], dy = pts[i][1] - pts[i-1][1];
            dists.push(dists[i-1] + Math.hypot(dx, dy));
        }

        const total = dists[dists.length - 1];

        // 3) compute cut positions (equal-length chunks)
        const cuts = d3.range(0, N+1).map(k => (k/ N) * total);

        // 4) build screen-space polylines for each chunk, including interpolated endpoints
        const segments = [];
        joinedLines.forEach(pts => {
        const dists = [0];
        for (let i = 1; i < pts.length; ++i) {
            const dx = pts[i][0] - pts[i-1][0];
            const dy = pts[i][1] - pts[i-1][1];
            dists.push(dists[i-1] + Math.hypot(dx, dy));
        }

        const total = dists[dists.length - 1];
        if (!isFinite(total) || total === 0) return;

        const cuts = d3.range(0, N + 1).map(k => (k / N) * total);

        for (let k = 0; k < N; ++k) {
            const aLen = cuts[k], bLen = cuts[k + 1];
            const aPt  = pointAtLength(dists, pts, aLen);
            const bPt  = pointAtLength(dists, pts, bLen);

            const poly = [aPt];
            for (let i = 1; i < pts.length - 1; ++i) {
            if (dists[i] > aLen && dists[i] < bLen) poly.push(pts[i]);
            }
            poly.push(bPt);
            segments.push(poly);
        }
        });


        let r = 0;
        let g = 0;
        let b = 255;
        let range = d3.range(0, segments.length, 1);
        let colors = [];
        range.forEach(function(d,i){
            r += 1;
            if (r == 255) {
                r = 0;
                g += 1;
            }  
            colors.push(`rgb(${r},${g},${b})`);
        })

        // 5) render: one path per segment with its own stroke

        let gg = svg.append("g");
        gg.selectAll('path.segment')
            .data(segments)
            .enter()
            .append('path')
            .style('stroke', (d,i) => colors[i])
            .attr('d', polylineToPath);



    });

    



});

// helper: linear interpolate between two [x,y] given target distance along the full line
function pointAtLength(dists, pts, target) {
    // find segment containing the target distance
    let i = d3.bisectRight(dists, target) - 1;
    i = Math.max(0, Math.min(i, pts.length - 2));
    const segStart = dists[i];
    const segLen   = dists[i+1] - dists[i];
    const t = segLen === 0 ? 0 : (target - segStart) / segLen;
    const a = pts[i], b = pts[i+1];
    return [a[0] + t*(b[0]-a[0]), a[1] + t*(b[1]-a[1])];
}

// utility: convert [[x,y], ...] to SVG path "M x y L ..."
function polylineToPath(arr){
    return arr.length
        ? `M${arr[0][0]},${arr[0][1]}L${arr.slice(1).map(p => `${p[0]},${p[1]}`).join('L')}`
        : '';
}

function projectPoint(path, coord) {
  let x, y;
  const s = path.projection().stream({
    point: (_x, _y) => { x = _x; y = _y; },
    sphere: () => {},
    lineStart: () => {},
    lineEnd: () => {},
    polygonStart: () => {},
    polygonEnd: () => {}
  });
  s.point(coord[0], coord[1]);
  return [x, y];
}