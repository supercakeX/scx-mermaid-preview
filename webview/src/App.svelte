<script lang="ts">
  import mermaid from '@mermaid-chart/mermaid';
  import Panzoom from '@panzoom/panzoom';
  import { onMount, onDestroy } from 'svelte';
  import layouts from '@mermaid-chart/layout-elk';
  import { vscode } from './utility/vscode'
  import ErrorMessage from './ErrorMessage.svelte';
  import Sidebar from './Sidebar.svelte';
  import { diagramContent as diagramData } from './diagramData';
  import LeftSideBar from './LeftSideBar.svelte';
  import { prepareLogosIcons } from '../../src/previewmarkdown/shared-mermaid/prepareLogosIcons';

  $: diagramContent = diagramData;
 
  let errorMessage = "";
  let panzoomInstance: ReturnType<typeof Panzoom> | null = null;
  let panEnabled = false;
  let hasErrorOccured= false;
  let theme: 'default' | 'base' | 'dark' | 'forest' | 'neutral' | 'neo' | 'neo-dark' | 'redux' | 'redux-dark' | 'redux-color' | 'redux-dark-color' | 'mc' | 'null' = 'neo'; 
  $: zoomLevel = 100;
  let maxZoomLevel = 5;
  let maxTextSize = 90000;
  let maxEdges = 1000;
  $: sidebarBackgroundColor = theme?.includes("dark")? "#4d4d4d" : "white";
  $: iconBackgroundColor = theme?.includes("dark") ? "#4d4d4d" : "white";
  $: svgColor = theme?.includes("dark") ? "white" : "#2329D6";
  $: shadowColor = theme?.includes("dark")? "#6b6b6b" : "#A3BDFF";

  let panEventHandlers = {
    mouseDown: null,
    mouseUp: null,
    mouseLeave: null
  }

  // Middle-button panning is handled separately from Panzoom's built-in pan so that it
  // works at any time, even when the toolbar's Pan mode is off.
  let middlePan: { pointerId: number; startX: number; startY: number; startPan: { x: number; y: number } } | null = null;
  let isMiddlePanning = false;
  let diagramElement: HTMLElement | null = null;

  function preventMiddleButtonDefault(event: MouseEvent) {
    // Stop the browser's middle-click autoscroll/paste affordances.
    if (event.button === 1) {
      event.preventDefault();
    }
  }

  function startMiddlePan(event: PointerEvent) {
    if (event.button !== 1 || !panzoomInstance) {
      return;
    }
    const element = event.currentTarget as HTMLElement;

    // Keep Panzoom from also treating this press as one of its own (left-button) drags.
    event.preventDefault();
    event.stopImmediatePropagation();

    middlePan = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPan: panzoomInstance.getPan(),
    };
    isMiddlePanning = true;
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best effort; the window listeners still end the drag.
    }
    updateCursorStyle();
  }

  function moveMiddlePan(event: PointerEvent) {
    if (!middlePan || event.pointerId !== middlePan.pointerId || !panzoomInstance) {
      return;
    }
    event.preventDefault();
    const scale = panzoomInstance.getScale() || 1;
    // "disablePan: false" here only applies to this pan call, so a middle-button drag
    // can move the diagram even while Pan mode (and therefore Panzoom's own pan) is off.
    // Skip Panzoom's "outside" containment as well: at the default fit-to-view zoom the
    // diagram is exactly as large as its container, so containment would otherwise clamp
    // a middle-button drag to (almost) zero and it would feel like nothing can be moved.
    panzoomInstance.pan(
      middlePan.startPan.x + (event.clientX - middlePan.startX) / scale,
      middlePan.startPan.y + (event.clientY - middlePan.startY) / scale,
      { animate: false, disablePan: false, contain: false }
    );
  }

  function endMiddlePan(event?: PointerEvent) {
    if (!middlePan || (event && event.pointerId !== middlePan.pointerId)) {
      return;
    }
    const pointerId = middlePan.pointerId;
    middlePan = null;
    isMiddlePanning = false;
    if (diagramElement?.hasPointerCapture?.(pointerId)) {
      try {
        diagramElement.releasePointerCapture(pointerId);
      } catch {
        // The pointer may already have been released by the browser.
      }
    }
    updateCursorStyle();
  }

  function bindMiddlePan(element: HTMLElement | null) {
    if (!element) {
      return;
    }
    diagramElement = element;
    // Use capture on the diagram so middle-button presses never reach Panzoom's own
    // pointerdown handler or start native autoscroll.
    element.addEventListener("pointerdown", startMiddlePan, { capture: true });
    element.addEventListener("mousedown", preventMiddleButtonDefault);
    element.addEventListener("auxclick", preventMiddleButtonDefault);
    element.addEventListener("lostpointercapture", endMiddlePan);
    window.addEventListener("pointermove", moveMiddlePan, { passive: false });
    window.addEventListener("pointerup", endMiddlePan);
    window.addEventListener("pointercancel", endMiddlePan);
    window.addEventListener("blur", endMiddlePan);
  }

  function unbindMiddlePan() {
    if (diagramElement) {
      diagramElement.removeEventListener("pointerdown", startMiddlePan, { capture: true });
      diagramElement.removeEventListener("mousedown", preventMiddleButtonDefault);
      diagramElement.removeEventListener("auxclick", preventMiddleButtonDefault);
      diagramElement.removeEventListener("lostpointercapture", endMiddlePan);
      diagramElement = null;
    }
    window.removeEventListener("pointermove", moveMiddlePan);
    window.removeEventListener("pointerup", endMiddlePan);
    window.removeEventListener("pointercancel", endMiddlePan);
    window.removeEventListener("blur", endMiddlePan);
  }

    async function initializeMermaid() {
      try {
        mermaid.registerLayoutLoaders(layouts);
        mermaid.registerIconPacks([
          {
            name: 'fa',
            loader: () => import('@iconify-json/fa6-regular').then((m) => m.icons),
          },
          {
            name: 'aws',
            loader: () => import('@mermaid-chart/icons-aws').then((m) => m.icons),
          },
          {
            name: 'azure',
            loader: () => import('@mermaid-chart/icons-azure').then((m) => m.icons),
          },
          {
            name: 'gcp',
            loader: () => import('@mermaid-chart/icons-gcp').then((m) => m.icons),
          },
          {
            name: 'logos',
            loader: () => import('@iconify-json/logos').then((module) => prepareLogosIcons(module.icons)),
          },
          {
            name: 'mdi',
            loader: () => import('@iconify-json/mdi').then((module) => module.icons),
          },
        ]);
        await mermaid.initialize({
          startOnLoad: false,
          suppressErrorRendering: true,
          theme: theme,
          maxEdges: maxEdges,
          maxTextSize: maxTextSize,
        });
      } catch (error) {
        console.error('Error initializing Mermaid:', error);
      }
    }

  async function validateDiagramOnly(content: string) {
    try {
      await initializeMermaid();
      await mermaid.parse(content || 'info');
      vscode.postMessage({
        type: "validationResult",
        valid: true
      });
    } catch (error) {
      vscode.postMessage({
        type: "validationResult",
        valid: false,
        message: `Syntax error in text: ${error.message || error}`
      });
    }
  }

  async function renderDiagram() {
      await initializeMermaid();

    const element = document.getElementById("mermaid-diagram");
    if (element && diagramContent) {
      let diagramType;
      try {
        const parsed = await mermaid.parse(diagramContent || 'info')
        diagramType = parsed?.diagram?.type;
        if (parsed?.config?.theme && 
            ['default', 'base', 'dark' , 'forest' , 'neutral' , 'neo' , 'neo-dark' , 'redux' , 'redux-dark' , 'redux-color' , 'redux-dark-color' , 'mc' , 'null'].includes(parsed.config.theme)) {
          theme = parsed.config.theme;
        }
        errorMessage = "";
        const currentScale = panzoomInstance?.getScale() || 1;
        const currentPan = panzoomInstance?.getPan() || { x: 0, y: 0 };
        const { svg } = await mermaid.render("diagram-graph", diagramContent);
        element.innerHTML = svg;
        if (theme?.includes("dark")) {
          element.style.backgroundColor= "#1e1e1e"
        } else {
          element.style.backgroundColor =  "white"
        }

        const svgElement = element.querySelector("svg");
        
        const nodes = svgElement.querySelectorAll('.node');
        nodes.forEach(node => {
          // For each node with an icon, ensure text has enough space
          const labelGroup = node.querySelector('.label');
          if (labelGroup) {
            const iconElement = labelGroup.querySelector('.fa, .fas, .far, .fab');
            if (iconElement) {
              // Find the text element and ensure it has enough space
              const foreignObject = labelGroup.querySelector('foreignObject');
              if (foreignObject) {
                // Make sure foreignObject is wide enough
                const currentWidth = parseInt(foreignObject.getAttribute('width') || '0', 10);
                if (currentWidth > 0) {
                  foreignObject.setAttribute('width', `${currentWidth + 30}px`);
                }
                
                // Ensure text doesn't wrap
                const divs = foreignObject.querySelectorAll('div');
                divs.forEach(div => {
                  div.style.whiteSpace = 'nowrap';
                  div.style.overflow = 'visible';
                });
              }
            }
          }
        });

        if (svgElement) {
          svgElement.style.height = "100%";
          svgElement.style.width = "auto";

          if (!panzoomInstance) {
          panzoomInstance = Panzoom(element, {
            maxScale: maxZoomLevel,
            minScale: 0.5,
            contain: "outside",
          });

          element.addEventListener("wheel", (event) => {
            panzoomInstance?.zoomWithWheel(event);
            updateZoomLevel();
          });
        }
        panzoomInstance.setOptions({ disablePan: !panEnabled });
        panzoomInstance.zoom(currentScale, { animate: false });
        panzoomInstance.pan(currentPan.x, currentPan.y, { animate: false });

          updateCursorStyle();
        }
        vscode.postMessage({
          type: "renderSuccess",
          diagramType,
        });
        if(hasErrorOccured){
          vscode.postMessage({
            type: "clearError", 
          });
          hasErrorOccured = false
        }
      } catch (error) {
        errorMessage = `Syntax error in text: ${error.message || error}`;
        vscode.postMessage({
          type: "error",
          message: errorMessage,
          diagramType,
        });
        hasErrorOccured = true
        element.innerHTML = "";
      }
    }
  }

  function togglePan() {
    panEnabled = !panEnabled;
    
    if (panzoomInstance) {
      // Configure panzoom with the new state
      panzoomInstance.setOptions({ 
        disablePan: !panEnabled
      });
      
      // Remove event listeners if they exist
      if (panEventHandlers.mouseDown && panEventHandlers.mouseUp) {
        // PanZoom doesn't have an 'off' method, so we need to track our own DOM event handlers
        const element = document.getElementById("mermaid-diagram");
        if (element) {
          element.removeEventListener('panzoomstart', panEventHandlers.mouseDown);
          element.removeEventListener('panzoomend', panEventHandlers.mouseUp);
        }
      }
      
      if (panEnabled) {
        const element = document.getElementById("mermaid-diagram");
        if (element) {
          // Create event handlers
          panEventHandlers.mouseDown = () => {
            element.style.cursor = 'grabbing';
            console.log("PanZoom start");
          };
          
          panEventHandlers.mouseUp = () => {
            if (panEnabled) element.style.cursor = 'grab';
            console.log("PanZoom end");
          };
          
          // Connect to PanZoom's events using DOM event listeners
          element.addEventListener('panzoomstart', panEventHandlers.mouseDown);
          element.addEventListener('panzoomend', panEventHandlers.mouseUp);
          
          // Set initial cursor
          element.style.cursor = 'grab';
        }
      } else {
        // Reset cursor when pan is disabled
        const element = document.getElementById("mermaid-diagram");
        if (element) {
          element.style.cursor = 'default';
        }
      }
    }
  }

  function updateCursorStyle() {
    const element = document.getElementById("mermaid-diagram");
    if (element) {
      element.style.cursor = isMiddlePanning ? 'grabbing' : panEnabled ? `grab` : 'default';
    }
  }
  function updateZoomLevel() {
    if (panzoomInstance) {
      zoomLevel = Math.round(panzoomInstance.getScale() * 100);
    }
  }

  function zoomIn() {
    panzoomInstance?.zoomIn();
    updateZoomLevel();
  }

  function zoomOut() {
    panzoomInstance?.zoomOut();
    updateZoomLevel();
  }

  function resetView() {
    panzoomInstance?.reset();
    updateZoomLevel();
  }


  window.addEventListener("message", async (event) => {
    const { type, content, currentTheme, isFileChange, validateOnly, maxZoom, maxCharLength, maxEdge } = event.data;
    if (type === "update") {
      if (validateOnly && content) {
        // Just validate without updating UI
        await validateDiagramOnly(content);
      } else if (content) {
        // Regular rendering flow
        diagramContent = content;
        theme = currentTheme;
        maxZoomLevel = maxZoom        
        maxEdges = maxEdge; 
        maxTextSize= maxCharLength;
        if (isFileChange) {
          panzoomInstance?.reset();
          updateZoomLevel();
        }
        await renderDiagram();
        if (panzoomInstance) {
          panzoomInstance.setOptions({ maxScale: maxZoomLevel });
        } 
      }
    }
  });

  onMount(async () => {
    bindMiddlePan(document.getElementById("mermaid-diagram"));
    const appElement = document.getElementById("app");
    const initialContent = appElement?.dataset.initialContent;
    const currentTheme = appElement?.dataset.currentTheme;
    if (initialContent) {
      diagramContent = decodeURIComponent(initialContent);
      theme = decodeURIComponent(currentTheme) as "default" | "base" | "dark" | "forest" | "neutral" | "null";
      renderDiagram();
    } else {
      renderDiagram();
      updateZoomLevel();
    }
  });

  onDestroy(() => {
    endMiddlePan();
    unbindMiddlePan();
  });
</script>

<style>
  #mermaid-diagram {
    height: 100vh;
    cursor: pointer;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  :global(#mermaid-diagram.pan-enabled) {
    cursor: grab;
  }
  
  :global(#mermaid-diagram.pan-enabled:active) {
    cursor: grabbing;
  }
  #app-container {
    flex-direction: column;
    width: 100%;
    height: 100vh;
    gap: 10px;
  }
  .sidebar-container {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
</style>


<div id="app-container" style="background: {theme?.includes('dark') ? '#1e1e1e' : 'white'}">
  <ErrorMessage {errorMessage} />
  <div id="mermaid-diagram"></div>
  <div class="sidebar-container">
    {#if !errorMessage}
    <LeftSideBar {iconBackgroundColor} {sidebarBackgroundColor} {shadowColor} {svgColor} {theme}/>
    <Sidebar {panEnabled} {iconBackgroundColor} {sidebarBackgroundColor} {shadowColor} {svgColor} {zoomLevel} {togglePan} {zoomOut} {resetView} {zoomIn} />
  {/if}
  </div>

</div>
