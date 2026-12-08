import * as d3 from 'd3';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  Focus,
  Maximize2,
  Printer,
  RotateCcw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CITATION_MAP } from '../data/citations';
import { ACTIVE_CONFLICTS } from '../data/evidenceTables';
import type { CatalogArea, ResearchReport } from '../types/catalog';
import {
  AREA_NODE_COLORS,
  buildCitationGraph,
  filterCitationGraph,
  getNodeNeighborhood,
  type CitationGraphLink,
  type CitationGraphNode,
  type GraphViewScope,
  type ReportGraphNode,
} from '../utils/citationGraph';

interface CitationNetworkViewProps {
  reports: ResearchReport[];
  initialFocusedReportId?: string | null;
  onOpenReport: (reportId: string) => void;
  onPrintReport: (reportId: string) => void;
}

type SimNode = CitationGraphNode & d3.SimulationNodeDatum;
type SimLink = Omit<CitationGraphLink, 'source' | 'target'> &
  d3.SimulationLinkDatum<SimNode> & {
    sourceId: string;
    targetId: string;
  };

const SCOPE_OPTIONS: Array<{ id: GraphViewScope; label: string }> = [
  { id: 'all', label: 'Full Network' },
  { id: 'primary-and-bridges', label: 'Primary & Bridges' },
  { id: 'reports-only', label: 'Reports & Cross-Refs' },
  { id: 'conflicts-only', label: 'Conflict Sources' },
];

const AREA_OPTIONS: Array<CatalogArea | 'All'> = [
  'All',
  'Safety & Capability',
  'Interpretability & Introspection',
  'Attractors & Honesty',
  'Open-Weight Models & Tokenizers',
  'Consciousness & Formal Tools',
  'Custom Deep Research',
];

function nodeRadius(node: CitationGraphNode): number {
  if (node.kind === 'report') {
    return Math.min(31, 20 + Math.sqrt(Math.max(1, node.citationCount)) * 2.1);
  }
  if (node.isSharedBridge) return 11.5;
  if (node.hasConflict) return 9;
  return node.sourceType === 'Secondary' ? 6.5 : 7.8;
}

export function CitationNetworkView({
  reports,
  initialFocusedReportId = null,
  onOpenReport,
  onPrintReport,
}: CitationNetworkViewProps) {
  const [scope, setScope] = useState<GraphViewScope>('all');
  const [selectedArea, setSelectedArea] = useState<CatalogArea | 'All'>('All');
  const [focusedReportId, setFocusedReportId] = useState<string | null>(initialFocusedReportId);
  const [showReportLinks, setShowReportLinks] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialFocusedReportId
      ? `report:${initialFocusedReportId}`
      : reports[0]
      ? `report:${reports[0].id}`
      : null
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{
    node: CitationGraphNode;
    x: number;
    y: number;
  } | null>(null);
  const [layoutSeed, setLayoutSeed] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [dimensions, setDimensions] = useState({ width: 920, height: 640 });

  useEffect(() => {
    if (initialFocusedReportId) {
      setFocusedReportId(initialFocusedReportId);
      setSelectedNodeId(`report:${initialFocusedReportId}`);
    }
  }, [initialFocusedReportId]);

  const fullGraph = useMemo(
    () => buildCitationGraph(reports, CITATION_MAP, ACTIVE_CONFLICTS),
    [reports]
  );

  const { graph, matchedNodeIds } = useMemo(
    () =>
      filterCitationGraph(fullGraph, {
        area: selectedArea,
        scope,
        showReportLinks,
        focusedReportId,
        searchQuery,
      }),
    [fullGraph, selectedArea, scope, showReportLinks, focusedReportId, searchQuery]
  );

  const reportNodesList = useMemo(
    () =>
      graph.nodes
        .filter((n): n is ReportGraphNode => n.kind === 'report')
        .sort((a, b) => a.reportId.localeCompare(b.reportId)),
    [graph.nodes]
  );

  // Keep selectedNodeId valid if filters hide it
  useEffect(() => {
    if (selectedNodeId && !graph.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(reportNodesList[0]?.id ?? graph.nodes[0]?.id ?? null);
    }
  }, [graph.nodes, reportNodesList, selectedNodeId]);

  const activeNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId]
  );

  const activeNeighborhood = useMemo(
    () => (selectedNodeId ? getNodeNeighborhood(graph, selectedNodeId) : null),
    [graph, selectedNodeId]
  );

  const highlightTargetId = hoveredNodeId ?? selectedNodeId;
  const highlightNeighborhood = useMemo(
    () => (highlightTargetId ? getNodeNeighborhood(graph, highlightTargetId) : null),
    [graph, highlightTargetId]
  );

  // Track responsive container width via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const nextWidth = Math.max(320, Math.round(rect.width));
      const nextHeight = nextWidth < 640 ? 440 : 640;
      setDimensions((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight }
      );
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Build & run D3 force-directed simulation when graph data or dimensions change
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const { width, height } = dimensions;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (graph.nodes.length === 0) return;

    // Seed report nodes in a clean deterministic ring so initial layout is airy & symmetrical
    const visibleReports = graph.nodes.filter((n) => n.kind === 'report');
    const reportRingRadius = Math.min(width, height) * (scope === 'reports-only' ? 0.3 : 0.27);
    const reportPosMap = new Map<string, { x: number; y: number }>();

    visibleReports.forEach((node, idx) => {
      const angle = (idx / Math.max(1, visibleReports.length)) * Math.PI * 2 - Math.PI / 2;
      reportPosMap.set(node.id, {
        x: width / 2 + Math.cos(angle) * reportRingRadius,
        y: height / 2 + Math.sin(angle) * reportRingRadius,
      });
    });

    const simNodes: SimNode[] = graph.nodes.map((node, idx) => {
      if (node.kind === 'report') {
        const pos = reportPosMap.get(node.id) ?? { x: width / 2, y: height / 2 };
        return { ...node, x: pos.x, y: pos.y };
      }
      // Place sources near their primary citing report (or midpoint for bridge sources)
      const citingPositions = node.citingReportIds
        .map((rid) => reportPosMap.get(`report:${rid}`))
        .filter((p): p is { x: number; y: number } => Boolean(p));
      const avgX =
        citingPositions.length > 0
          ? citingPositions.reduce((s, p) => s + p.x, 0) / citingPositions.length
          : width / 2;
      const avgY =
        citingPositions.length > 0
          ? citingPositions.reduce((s, p) => s + p.y, 0) / citingPositions.length
          : height / 2;
      const spreadAngle = ((idx * 137.5) % 360) * (Math.PI / 180);
      const offset = node.isSharedBridge ? 28 : 74 + (idx % 3) * 18;
      return {
        ...node,
        x: avgX + Math.cos(spreadAngle) * offset,
        y: avgY + Math.sin(spreadAngle) * offset,
      };
    });

    const simLinks: SimLink[] = graph.links.map((l) => ({
      ...l,
      sourceId: l.source,
      targetId: l.target,
      source: l.source,
      target: l.target,
    }));

    // Subtle paper dot-grid background pattern
    const defs = svg.append('defs');
    const pattern = defs
      .append('pattern')
      .attr('id', 'archival-dot-grid')
      .attr('width', 24)
      .attr('height', 24)
      .attr('patternUnits', 'userSpaceOnUse');
    pattern
      .append('circle')
      .attr('cx', 12)
      .attr('cy', 12)
      .attr('r', 0.9)
      .attr('fill', '#D6D3CD')
      .attr('opacity', 0.65);

    svg
      .append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', 'url(#archival-dot-grid)')
      .style('cursor', 'grab')
      .on('click', () => {
        setSelectedNodeId(null);
      });

    const viewport = svg.append('g').attr('class', 'graph-viewport');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.35, 3.2])
      .on('zoom', (event) => {
        viewport.attr('transform', event.transform.toString());
      });

    zoomBehaviorRef.current = zoom;
    svg.call(zoom);

    const citationLinkGroup = viewport.append('g').attr('class', 'links-cites');
    const xrefLinkGroup = viewport.append('g').attr('class', 'links-xref');
    const xrefLabelGroup = viewport.append('g').attr('class', 'labels-xref');
    const sourceNodeGroup = viewport.append('g').attr('class', 'nodes-source');
    const reportNodeGroup = viewport.append('g').attr('class', 'nodes-report');

    const citeLinksData = simLinks.filter((l) => l.kind === 'cites');
    const xrefLinksData = simLinks.filter((l) => l.kind === 'report-ref');

    const citeLines = citationLinkGroup
      .selectAll<SVGLineElement, SimLink>('line')
      .data(citeLinksData, (d) => d.id)
      .join('line')
      .attr('data-link-id', (d) => d.id)
      .attr('stroke', '#CFCAC0')
      .attr('stroke-width', 1.1)
      .attr('stroke-opacity', 0.8);

    const xrefPaths = xrefLinkGroup
      .selectAll<SVGPathElement, SimLink>('path')
      .data(xrefLinksData, (d) => d.id)
      .join('path')
      .attr('data-link-id', (d) => d.id)
      .attr('fill', 'none')
      .attr('stroke', (d) => (d.sharedCitationIds && d.sharedCitationIds.length > 0 ? '#1E3A8A' : '#9A3412'))
      .attr('stroke-width', (d) => Math.min(3, 1.6 + (d.weight || 1) * 0.35))
      .attr('stroke-dasharray', (d) =>
        d.sharedCitationIds && d.sharedCitationIds.length > 0 ? 'none' : '5 4'
      )
      .attr('stroke-opacity', 0.78);

    const xrefLabels = xrefLabelGroup
      .selectAll<SVGGElement, SimLink>('g')
      .data(xrefLinksData, (d) => d.id)
      .join('g')
      .attr('data-xref-label', (d) => d.id)
      .style('pointer-events', 'none');

    xrefLabels
      .append('rect')
      .attr('rx', 3)
      .attr('ry', 3)
      .attr('fill', '#FAF9F6')
      .attr('fill-opacity', 0.92)
      .attr('stroke', '#E7E5E0')
      .attr('stroke-width', 0.75);

    xrefLabels
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('font-size', '9.5px')
      .attr('font-weight', '500')
      .attr('fill', '#44403C')
      .text((d) => d.label);

    // Measure xref label pills cleanly
    xrefLabels.each(function () {
      const group = d3.select(this);
      const textEl = group.select('text').node() as SVGTextElement | null;
      if (textEl) {
        const bbox = textEl.getBBox();
        group
          .select('rect')
          .attr('x', bbox.x - 5)
          .attr('y', bbox.y - 2)
          .attr('width', bbox.width + 10)
          .attr('height', bbox.height + 4);
      }
    });

    const sourceNodesData: SimNode[] = simNodes.filter((n) => n.kind === 'source');
    const reportNodesData: SimNode[] = simNodes.filter((n) => n.kind === 'report');

    const simulation = d3
      .forceSimulation<SimNode>(simNodes)
      .force(
        'link',
        d3
          .forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance((d) => {
            if (d.kind === 'report-ref') return scope === 'reports-only' ? 210 : 250;
            const targetNode = typeof d.target === 'object' ? d.target : null;
            if (targetNode && targetNode.kind === 'source' && targetNode.isSharedBridge) {
              return 115;
            }
            return 84;
          })
          .strength((d) => (d.kind === 'report-ref' ? 0.28 : 0.65))
      )
      .force(
        'charge',
        d3.forceManyBody<SimNode>().strength((d) => {
          if (d.kind === 'report') return scope === 'reports-only' ? -680 : -460;
          return d.isSharedBridge ? -170 : -62;
        })
      )
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force(
        'collide',
        d3
          .forceCollide<SimNode>()
          .radius((d) => (d.kind === 'report' ? nodeRadius(d) + 34 : nodeRadius(d) + 9))
          .iterations(2)
      )
      .force('x', d3.forceX<SimNode>(width / 2).strength(0.045))
      .force('y', d3.forceY<SimNode>(height / 2).strength(0.055));

    const dragBehavior = d3
      .drag<SVGGElement, SimNode>()
      .on('start', (event, d) => {
        if (!event.active) simulation.alphaTarget(0.25).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        // Keep pinned where user dropped it; double-click releases
        d.fx = event.x;
        d.fy = event.y;
      });

    // Source node groups
    const sourceGroups = sourceNodeGroup
      .selectAll<SVGGElement, SimNode>('g')
      .data(sourceNodesData, (d) => d.id)
      .join('g')
      .attr('data-node-id', (d) => d.id)
      .attr('data-node-kind', 'source')
      .style('cursor', 'pointer')
      .call(dragBehavior);

    // Outer conflict or bridge ring
    sourceGroups
      .filter((d) => d.kind === 'source' && (d.isSharedBridge || d.hasConflict))
      .append('circle')
      .attr('class', 'node-halo')
      .attr('r', (d) => nodeRadius(d) + 3.5)
      .attr('fill', 'none')
      .attr('stroke', (d) =>
        d.kind === 'source' && d.hasConflict ? '#B45309' : '#1E3A8A'
      )
      .attr('stroke-width', (d) => (d.kind === 'source' && d.isSharedBridge ? 1.8 : 1.4))
      .attr('stroke-dasharray', (d) =>
        d.kind === 'source' && d.hasConflict && !d.isSharedBridge ? '3 2' : 'none'
      );

    sourceGroups
      .append('circle')
      .attr('class', 'node-core')
      .attr('r', (d) => nodeRadius(d))
      .attr('fill', (d) => {
        if (d.kind !== 'source') return '#334155';
        if (d.isSharedBridge) return '#1E3A8A';
        if (d.hasConflict) return '#FEF3C7';
        return d.sourceType === 'Secondary' ? '#FAF9F6' : '#3F3C38';
      })
      .attr('stroke', (d) => {
        if (d.kind !== 'source') return '#FFFFFF';
        if (d.isSharedBridge) return '#FFFFFF';
        if (d.hasConflict) return '#B45309';
        return d.sourceType === 'Secondary' ? '#78716C' : '#FFFFFF';
      })
      .attr('stroke-width', 1.5);

    // Labels for bridge sources & conflict sources
    sourceGroups
      .filter((d) => d.kind === 'source' && (d.isSharedBridge || d.hasConflict))
      .append('text')
      .attr('y', (d) => nodeRadius(d) + 13)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('font-size', '9.5px')
      .attr('font-weight', '600')
      .attr('fill', (d) => (d.kind === 'source' && d.isSharedBridge ? '#1E3A8A' : '#92400E'))
      .attr('stroke', '#FAF9F6')
      .attr('stroke-width', 3.5)
      .attr('stroke-linejoin', 'round')
      .style('paint-order', 'stroke')
      .style('pointer-events', 'none')
      .text((d) => d.label);

    // Report node groups
    const reportGroups = reportNodeGroup
      .selectAll<SVGGElement, SimNode>('g')
      .data(reportNodesData, (d) => d.id)
      .join('g')
      .attr('data-node-id', (d) => d.id)
      .attr('data-node-kind', 'report')
      .style('cursor', 'pointer')
      .call(dragBehavior);

    reportGroups
      .append('circle')
      .attr('class', 'node-selection-ring')
      .attr('r', (d) => nodeRadius(d) + 5)
      .attr('fill', 'none')
      .attr('stroke', '#1E3A8A')
      .attr('stroke-width', 2)
      .attr('opacity', 0);

    reportGroups
      .append('circle')
      .attr('class', 'node-core')
      .attr('r', (d) => nodeRadius(d))
      .attr('fill', (d) => (d.kind === 'report' ? AREA_NODE_COLORS[d.area] : '#1E3A8A'))
      .attr('stroke', '#FFFFFF')
      .attr('stroke-width', 2.5);

    reportGroups
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('font-size', '10.5px')
      .attr('font-weight', '700')
      .attr('fill', '#FFFFFF')
      .style('pointer-events', 'none')
      .text((d) => d.label);

    reportGroups
      .append('text')
      .attr('class', 'report-caption')
      .attr('y', (d) => nodeRadius(d) + 15)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'Plus Jakarta Sans, sans-serif')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .attr('fill', '#141413')
      .attr('stroke', '#FAF9F6')
      .attr('stroke-width', 4)
      .attr('stroke-linejoin', 'round')
      .style('paint-order', 'stroke')
      .style('pointer-events', 'none')
      .text((d) => (d.kind === 'report' ? d.shortTitle : d.label));

    // Shared interaction handlers
    const attachNodeEvents = (
      selection: d3.Selection<SVGGElement, SimNode, SVGGElement, unknown>
    ) => {
      selection
        .on('click', (event, d) => {
          event.stopPropagation();
          setSelectedNodeId(d.id);
        })
        .on('dblclick', (event, d) => {
          event.stopPropagation();
          d.fx = null;
          d.fy = null;
          simulation.alpha(0.3).restart();
        })
        .on('mouseenter', (event, d) => {
          setHoveredNodeId(d.id);
          const containerRect = containerRef.current?.getBoundingClientRect();
          if (containerRect) {
            setTooltip({
              node: d,
              x: event.clientX - containerRect.left,
              y: event.clientY - containerRect.top,
            });
          }
        })
        .on('mousemove', (event, d) => {
          const containerRect = containerRef.current?.getBoundingClientRect();
          if (containerRect) {
            setTooltip({
              node: d,
              x: event.clientX - containerRect.left,
              y: event.clientY - containerRect.top,
            });
          }
        })
        .on('mouseleave', () => {
          setHoveredNodeId(null);
          setTooltip(null);
        });
    };

    attachNodeEvents(sourceGroups);
    attachNodeEvents(reportGroups);

    const updatePositions = () => {
      citeLines
        .attr('x1', (d) => (d.source as SimNode).x ?? 0)
        .attr('y1', (d) => (d.source as SimNode).y ?? 0)
        .attr('x2', (d) => (d.target as SimNode).x ?? 0)
        .attr('y2', (d) => (d.target as SimNode).y ?? 0);

      xrefPaths.attr('d', (d) => {
        const s = d.source as SimNode;
        const t = d.target as SimNode;
        const sx = s.x ?? 0;
        const sy = s.y ?? 0;
        const tx = t.x ?? 0;
        const ty = t.y ?? 0;
        const mx = (sx + tx) / 2;
        const my = (sy + ty) / 2;
        const dx = tx - sx;
        const dy = ty - sy;
        const dist = Math.hypot(dx, dy) || 1;
        const curveOffset = Math.min(92, Math.max(52, dist * 0.28));
        const cx = mx - (dy / dist) * curveOffset;
        const cy = my + (dx / dist) * curveOffset;
        return `M${sx},${sy} Q${cx},${cy} ${tx},${ty}`;
      });

      xrefLabels.attr('transform', (d) => {
        const s = d.source as SimNode;
        const t = d.target as SimNode;
        const sx = s.x ?? 0;
        const sy = s.y ?? 0;
        const tx = t.x ?? 0;
        const ty = t.y ?? 0;
        const mx = (sx + tx) / 2;
        const my = (sy + ty) / 2;
        const dx = tx - sx;
        const dy = ty - sy;
        const dist = Math.hypot(dx, dy) || 1;
        const curveOffset = Math.min(92, Math.max(52, dist * 0.28)) * 0.52;
        const lx = mx - (dy / dist) * curveOffset;
        const ly = my + (dx / dist) * curveOffset;
        return `translate(${lx},${ly})`;
      });

      sourceGroups.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
      reportGroups.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    };

    // Pre-settle synchronously so the network renders cleanly composed on first paint
    simulation.stop();
    for (let i = 0; i < 140; i += 1) {
      simulation.tick();
    }
    updatePositions();

    // Auto-fit initial camera cleanly with generous archival margin
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of simNodes) {
      const pad = n.kind === 'report' ? 88 : 28;
      minX = Math.min(minX, (n.x ?? width / 2) - pad);
      maxX = Math.max(maxX, (n.x ?? width / 2) + pad);
      minY = Math.min(minY, (n.y ?? height / 2) - pad);
      maxY = Math.max(maxY, (n.y ?? height / 2) + pad);
    }
    const boundsW = Math.max(1, maxX - minX);
    const boundsH = Math.max(1, maxY - minY);
    const initialScale = Math.min(1.0, Math.max(0.45, 0.84 * Math.min(width / boundsW, height / boundsH)));
    const translateX = width / 2 - ((minX + maxX) / 2) * initialScale;
    const translateY = height / 2 - ((minY + maxY) / 2) * initialScale;

    svg.call(
      zoom.transform,
      d3.zoomIdentity.translate(translateX, translateY).scale(initialScale)
    );

    simulation.on('tick', updatePositions);

    return () => {
      simulation.stop();
    };
  }, [graph, dimensions, scope, layoutSeed]);

  // Apply fast visual highlight styling without restarting the physics simulation
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);

    const hasSearch = searchQuery.trim().length > 0;
    const hasHighlight = Boolean(highlightNeighborhood);

    svg
      .selectAll<SVGGElement, SimNode>('g[data-node-id]')
      .transition()
      .duration(150)
      .attr('opacity', (d) => {
        if (hasSearch && matchedNodeIds.size > 0) {
          if (matchedNodeIds.has(d.id)) return 1;
          if (highlightNeighborhood?.connectedNodeIds.has(d.id)) return 0.72;
          return 0.18;
        }
        if (hasHighlight && highlightNeighborhood) {
          return highlightNeighborhood.connectedNodeIds.has(d.id) ? 1 : 0.22;
        }
        return 1;
      });

    svg
      .selectAll<SVGGElement, SimNode>('g[data-node-kind="report"]')
      .select<SVGCircleElement>('.node-selection-ring')
      .attr('opacity', (d) => (d.id === selectedNodeId || (hasSearch && matchedNodeIds.has(d.id)) ? 1 : 0));

    svg
      .selectAll<SVGLineElement, SimLink>('line[data-link-id]')
      .transition()
      .duration(150)
      .attr('stroke', (d) =>
        highlightNeighborhood?.connectedLinkIds.has(d.id) ? '#1E3A8A' : '#CFCAC0'
      )
      .attr('stroke-width', (d) =>
        highlightNeighborhood?.connectedLinkIds.has(d.id) ? 1.85 : 1.05
      )
      .attr('stroke-opacity', (d) => {
        if (hasHighlight && highlightNeighborhood) {
          return highlightNeighborhood.connectedLinkIds.has(d.id) ? 0.95 : 0.14;
        }
        return 0.78;
      });

    svg
      .selectAll<SVGPathElement, SimLink>('path[data-link-id]')
      .transition()
      .duration(150)
      .attr('stroke-opacity', (d) => {
        if (hasHighlight && highlightNeighborhood) {
          return highlightNeighborhood.connectedLinkIds.has(d.id) ? 1 : 0.14;
        }
        return 0.82;
      });

    svg
      .selectAll<SVGGElement, SimLink>('g[data-xref-label]')
      .transition()
      .duration(150)
      .attr('opacity', (d) => {
        if (scope === 'reports-only') return 1;
        if (highlightNeighborhood?.connectedLinkIds.has(d.id)) return 1;
        return 0;
      });
  }, [highlightNeighborhood, matchedNodeIds, scope, searchQuery, selectedNodeId]);

  const handleZoomBy = (factor: number) => {
    const svgEl = svgRef.current;
    const zoom = zoomBehaviorRef.current;
    if (!svgEl || !zoom) return;
    d3.select(svgEl).transition().duration(180).call(zoom.scaleBy, factor);
  };

  const handleResetView = () => {
    setLayoutSeed((s) => s + 1);
  };

  const handleResetFilters = () => {
    setScope('all');
    setSelectedArea('All');
    setFocusedReportId(null);
    setShowReportLinks(true);
    setSearchQuery('');
  };

  return (
    <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
      {/* Archival Masthead */}
      <section className="pb-6 border-b border-stone-200">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-wider text-stone-500 mb-2">
              D3 FORCE-DIRECTED CITATION CARTOGRAPHY · PROVENANCE TOPOLOGY
            </p>
            <h1 className="font-editorial text-3xl sm:text-[40px] font-medium tracking-tight text-[#141413] leading-[1.12]">
              Citation Network Graph
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-stone-600 leading-relaxed max-w-2xl">
              Explore how Uncharted Fields research dossiers connect to primary papers, secondary
              reports, shared bridge sources, and overlapping UFEC research anchors. Drag nodes to
              reposition, scroll to zoom, or select any dossier or source to inspect its lineage.
            </p>
          </div>

          <div className="shrink-0 flex flex-col sm:items-end gap-1 text-xs font-mono text-stone-600 tabular-nums">
            <div>
              {graph.stats.reportCount} dossiers · {graph.stats.sourceCount} evidence sources
            </div>
            <div className="text-stone-500">
              {graph.stats.citationEdgeCount} citations · {graph.stats.reportCrossRefCount} report
              cross-refs · {graph.stats.bridgeSourceCount} bridge sources
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Controls Toolbar */}
      <section
        aria-label="Citation network filters"
        className="py-4 border-b border-stone-200 space-y-3"
      >
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="graph-search" className="sr-only">
              Search nodes in the citation network
            </label>
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="graph-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Highlight dossier, source ID, author, or arXiv ID (e.g. UF-R05, [51], METR, ARC-AGI-3)..."
              className="w-full pl-10 pr-9 py-2 text-sm bg-white border border-stone-200 rounded-md text-[#141413] placeholder:text-stone-400 focus:outline-none focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear network search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 w-full sm:w-auto min-w-0">
              <label htmlFor="graph-area-select" className="text-xs font-medium text-stone-600 whitespace-nowrap shrink-0">
                Area
              </label>
              <select
                id="graph-area-select"
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value as CatalogArea | 'All')}
                className="flex-1 sm:flex-initial min-w-0 max-w-full py-2 pl-2.5 pr-7 text-xs font-medium bg-white border border-stone-200 rounded-md text-[#141413] focus:outline-none focus:border-[#1E3A8A]"
              >
                {AREA_OPTIONS.map((area) => (
                  <option key={area} value={area}>
                    {area === 'All' ? 'All Research Areas' : area}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto min-w-0">
              <label htmlFor="graph-focus-select" className="text-xs font-medium text-stone-600 whitespace-nowrap shrink-0">
                Focus
              </label>
              <select
                id="graph-focus-select"
                value={focusedReportId ?? 'All'}
                onChange={(e) => {
                  const val = e.target.value;
                  setFocusedReportId(val === 'All' ? null : val);
                  if (val !== 'All') {
                    setSelectedNodeId(`report:${val}`);
                  }
                }}
                className="flex-1 sm:flex-initial min-w-0 max-w-full sm:max-w-[230px] py-2 pl-2.5 pr-7 text-xs font-mono bg-white border border-stone-200 rounded-md text-[#141413] focus:outline-none focus:border-[#1E3A8A]"
              >
                <option value="All">All Dossiers ({reports.length})</option>
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.title.slice(0, 26)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowReportLinks((v) => !v)}
              aria-pressed={showReportLinks}
              className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showReportLinks
                  ? 'bg-[#F1EFEA] border-stone-300 text-[#141413]'
                  : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'
              }`}
            >
              {showReportLinks ? 'Cross-Refs: On' : 'Cross-Refs: Off'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Graph view scope"
            className="flex flex-wrap items-center gap-1.5"
          >
            {SCOPE_OPTIONS.map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                    active
                      ? 'bg-[#141413] text-white'
                      : 'bg-[#F1EFEA] text-stone-700 hover:bg-stone-200/80 hover:text-[#141413]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {searchQuery.trim() && (
            <div role="status" className="text-xs font-mono text-[#1E3A8A] tabular-nums">
              {matchedNodeIds.size} matching {matchedNodeIds.size === 1 ? 'node' : 'nodes'} highlighted
            </div>
          )}
        </div>
      </section>

      {/* Main Split Workspace: Interactive D3 Canvas + Archival Node Inspector */}
      <div className="pt-6 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* Left: D3 Graph Surface */}
        <section aria-label="Interactive citation network canvas" className="min-w-0 space-y-3">
          <div
            ref={containerRef}
            data-testid="citation-network-canvas"
            className="relative bg-[#FAF9F6] border border-stone-200 rounded-lg overflow-hidden"
          >
            {/* Top-right Zoom & Layout Controls */}
            <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-white/95 border border-stone-200 rounded-md p-1">
              <button
                type="button"
                onClick={() => handleZoomBy(1.25)}
                aria-label="Zoom in citation graph"
                className="p-1.5 text-stone-600 hover:text-[#141413] hover:bg-stone-100 rounded transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomBy(0.8)}
                aria-label="Zoom out citation graph"
                className="p-1.5 text-stone-600 hover:text-[#141413] hover:bg-stone-100 rounded transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Reset graph layout and fit view"
                className="p-1.5 text-stone-600 hover:text-[#141413] hover:bg-stone-100 rounded transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {graph.nodes.length === 0 ? (
              <div className="h-[460px] flex flex-col items-center justify-center p-8 text-center">
                <h2 className="font-editorial text-xl font-medium text-[#141413]">
                  No nodes match the current filter
                </h2>
                <p className="mt-2 text-sm text-stone-600 max-w-md">
                  Adjust the research area, view scope, or dossier focus to inspect the full
                  citation topology.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Network Filters</span>
                </button>
              </div>
            ) : (
              <svg
                ref={svgRef}
                width={dimensions.width}
                height={dimensions.height}
                role="img"
                aria-label={`Interactive D3 citation network showing ${graph.stats.reportCount} research dossiers and ${graph.stats.sourceCount} evidence sources`}
                className="block w-full select-none"
              />
            )}

            {/* Hover Tooltip */}
            {tooltip && (
              <div
                role="presentation"
                style={{
                  left: Math.min(Math.max(12, tooltip.x + 14), dimensions.width - 270),
                  top: Math.min(Math.max(12, tooltip.y - 12), dimensions.height - 110),
                }}
                className="pointer-events-none absolute z-20 w-64 bg-white/95 backdrop-blur-xs border border-stone-300 rounded-md p-3 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-stone-500">
                  <span className="font-semibold text-[#141413]">{tooltip.node.label}</span>
                  <span>
                    {tooltip.node.kind === 'report'
                      ? `${tooltip.node.citationCount} citations`
                      : tooltip.node.isSharedBridge
                      ? `Bridge (${tooltip.node.citingReportIds.length} reports)`
                      : tooltip.node.sourceType}
                  </span>
                </div>
                <div className="mt-1 text-xs font-medium text-[#141413] leading-snug line-clamp-2">
                  {tooltip.node.title}
                </div>
                <div className="mt-1.5 text-[11px] font-mono text-stone-500">
                  {tooltip.node.kind === 'report'
                    ? `${tooltip.node.area} · ${tooltip.node.anchors.join(', ')}`
                    : `${tooltip.node.orgOrAuthors ?? 'Source'} · ${tooltip.node.evidenceLabel}`}
                </div>
              </div>
            )}
          </div>

          {/* Crisp Editorial Legend & Quick Dossier Selector (Keyboard Accessible) */}
          <div className="bg-white border border-stone-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-600">
              <span className="font-mono text-[11px] text-stone-500 uppercase tracking-wider">
                Legend
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-[#1E3A8A] border border-white ring-1 ring-stone-300" />
                <span>Research Dossier</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#1E3A8A] ring-2 ring-offset-1 ring-[#1E3A8A]" />
                <span>Shared Bridge Source (2+ reports)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3F3C38]" />
                <span>Primary Source</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FAF9F6] border border-[#78716C]" />
                <span>Secondary Source</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FEF3C7] border border-[#B45309]" />
                <span>Active Conflict Source</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-5 border-t-2 border-dashed border-[#9A3412]" />
                <span>Shared Anchor Cross-Ref</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-5 border-t-2 border-[#1E3A8A]" />
                <span>Co-Cited Source Link</span>
              </span>
            </div>

            {reportNodesList.length > 0 && (
              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-stone-500 mr-1.5">
                  SELECT DOSSIER:
                </span>
                {reportNodesList.map((rNode) => {
                  const isSelected = selectedNodeId === rNode.id;
                  return (
                    <button
                      key={rNode.id}
                      type="button"
                      onClick={() => setSelectedNodeId(rNode.id)}
                      aria-pressed={isSelected}
                      className={`px-2.5 py-1 text-xs font-mono rounded transition-colors tabular-nums ${
                        isSelected
                          ? 'bg-[#1E3A8A] text-white font-semibold'
                          : 'bg-[#F5F3EF] text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {rNode.reportId}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: Archival Node & Lineage Inspector */}
        <aside aria-label="Selected network node inspector" className="xl:sticky xl:top-24 space-y-4">
          <div className="bg-white border border-stone-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200">
              <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-stone-600">
                <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A]" aria-hidden="true" />
                <span>NODE LINEAGE INSPECTOR</span>
              </div>
              {activeNode && (
                <span className="font-mono text-xs font-semibold text-[#1E3A8A] tabular-nums">
                  {activeNode.label}
                </span>
              )}
            </div>

            {!activeNode ? (
              <p className="pt-4 text-xs text-stone-600 leading-relaxed">
                Select any dossier node (e.g. UF-R01) or evidence source node in the graph to
                inspect its cross-references, shared anchors, provenance details, and direct export
                options.
              </p>
            ) : activeNode.kind === 'report' ? (
              <div className="pt-4 space-y-4">
                <div>
                  <div className="text-[11px] font-mono text-stone-500 mb-1">
                    {activeNode.area} · {activeNode.trackLabel} · {activeNode.publishedDate}
                  </div>
                  <h2 className="font-editorial text-lg font-medium text-[#141413] leading-snug">
                    {activeNode.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-stone-600 leading-relaxed">
                    {activeNode.subtitle}
                  </p>
                </div>

                <dl className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-100 text-xs">
                  <div>
                    <dt className="text-[11px] font-mono text-stone-400">CITATIONS</dt>
                    <dd className="font-mono font-semibold text-base text-[#141413] tabular-nums">
                      {activeNode.citationCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-mono text-stone-400">CROSS-REFS</dt>
                    <dd className="font-mono font-semibold text-base text-[#141413] tabular-nums">
                      {activeNeighborhood?.linkedReports.length ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-mono text-stone-400">ANCHORS</dt>
                    <dd className="font-mono font-semibold text-base text-[#141413] tabular-nums">
                      {activeNode.anchors.length}
                    </dd>
                  </div>
                </dl>

                <div className="text-xs font-mono text-stone-500">
                  Anchors: {activeNode.anchors.join(' · ')}
                </div>

                {/* Primary Actions for Selected Report */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenReport(activeNode.reportId)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#1E3A8A] hover:bg-[#172D6B] rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>Read Full Dossier</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintReport(activeNode.reportId)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 hover:border-stone-300 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print / PDF</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setFocusedReportId((curr) =>
                      curr === activeNode.reportId ? null : activeNode.reportId
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-[#F5F3EF] hover:bg-stone-200/80 rounded-md transition-colors"
                >
                  <Focus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {focusedReportId === activeNode.reportId
                      ? 'Exit Ego-Network Focus'
                      : `Isolate ${activeNode.reportId} Neighborhood`}
                  </span>
                </button>

                {/* Cross-Referenced Reports */}
                {activeNeighborhood && activeNeighborhood.linkedReports.length > 0 && (
                  <div className="pt-3 border-t border-stone-200">
                    <h3 className="font-sans text-[11px] font-mono uppercase tracking-wider text-stone-500 mb-2">
                      Cross-Referenced Dossiers ({activeNeighborhood.linkedReports.length})
                    </h3>
                    <ul className="space-y-2">
                      {activeNeighborhood.linkedReports.map((peer) => {
                        const edge = activeNeighborhood.reportLinks.find(
                          (l) =>
                            (l.source === activeNode.id && l.target === peer.id) ||
                            (l.target === activeNode.id && l.source === peer.id)
                        );
                        return (
                          <li key={peer.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedNodeId(peer.id)}
                              className="w-full text-left p-2.5 rounded-md bg-[#F9F8F6] hover:bg-[#F1EFEA] border border-stone-200 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                                <span className="font-semibold text-[#1E3A8A]">{peer.reportId}</span>
                                {edge && (
                                  <span className="text-[11px] text-stone-500 truncate">
                                    {edge.label}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-xs text-stone-700 line-clamp-1">
                                {peer.title}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Cited Evidence Sources */}
                {activeNeighborhood && activeNeighborhood.linkedSources.length > 0 && (
                  <div className="pt-3 border-t border-stone-200">
                    <h3 className="font-sans text-[11px] font-mono uppercase tracking-wider text-stone-500 mb-2">
                      Linked Evidence Sources ({activeNeighborhood.linkedSources.length})
                    </h3>
                    <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                      {activeNeighborhood.linkedSources.map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => setSelectedNodeId(src.id)}
                          className="w-full text-left px-2.5 py-2 rounded border border-stone-200 bg-white hover:border-[#1E3A8A] transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="font-semibold text-[#1E3A8A]">{src.label}</span>
                            <span className="text-stone-500">
                              {src.isSharedBridge
                                ? 'Bridge'
                                : src.hasConflict
                                ? 'Conflict'
                                : src.sourceType}
                            </span>
                          </div>
                          <div className="text-xs text-stone-800 line-clamp-1 mt-0.5">
                            {src.title}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Source Node Inspector */
              <div className="pt-4 space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono text-stone-500 mb-1">
                    <span>{activeNode.sourceType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeNode.accessState}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeNode.evidenceLabel}</span>
                  </div>
                  <h2 className="font-editorial text-base font-medium text-[#141413] leading-snug">
                    {activeNode.title}
                  </h2>
                </div>

                {activeNode.hasConflict && (
                  <div className="p-3 rounded-md bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-mono font-semibold text-amber-900">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>FLAGGED IN EVIDENCE CONFLICT</span>
                    </div>
                    <p className="leading-snug">{activeNode.conflictTitles.join(' · ')}</p>
                  </div>
                )}

                <dl className="space-y-2 text-xs pt-3 border-t border-stone-100">
                  {activeNode.orgOrAuthors && (
                    <div>
                      <dt className="text-[11px] font-mono text-stone-400">AUTHORS / ORG</dt>
                      <dd className="text-stone-800 mt-0.5">{activeNode.orgOrAuthors}</dd>
                    </div>
                  )}
                  {activeNode.date && (
                    <div>
                      <dt className="text-[11px] font-mono text-stone-400">DATE</dt>
                      <dd className="text-stone-800 mt-0.5">{activeNode.date}</dd>
                    </div>
                  )}
                  {activeNode.identifier && (
                    <div>
                      <dt className="text-[11px] font-mono text-stone-400">IDENTIFIER</dt>
                      <dd className="text-stone-800 font-mono mt-0.5 break-all">
                        {activeNode.identifier}
                      </dd>
                    </div>
                  )}
                </dl>

                {activeNode.note && (
                  <div className="pt-3 border-t border-stone-100">
                    <div className="text-[11px] font-mono text-stone-400 mb-1">PROVENANCE NOTE</div>
                    <p className="text-xs text-stone-700 leading-relaxed">{activeNode.note}</p>
                  </div>
                )}

                <div className="pt-3 border-t border-stone-100">
                  <h3 className="font-sans text-[11px] font-mono uppercase tracking-wider text-stone-500 mb-2">
                    Cited By Dossiers ({activeNode.citingReportIds.length})
                  </h3>
                  <div className="space-y-1.5">
                    {activeNode.citingReportIds.map((rid) => {
                      const targetReport = reports.find((r) => r.id === rid);
                      return (
                        <div
                          key={rid}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-md bg-[#F9F8F6] border border-stone-200"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(`report:${rid}`)}
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="font-mono text-xs font-semibold text-[#1E3A8A]">
                              {rid}
                            </div>
                            {targetReport && (
                              <div className="text-xs text-stone-700 truncate">
                                {targetReport.title}
                              </div>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenReport(rid)}
                            aria-label={`Open dossier ${rid}`}
                            className="shrink-0 px-2 py-1 text-[11px] font-medium text-[#1E3A8A] hover:underline whitespace-nowrap"
                          >
                            Open
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100">
                  <a
                    href={activeNode.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    <span>Visit Primary Source</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
