export namespace autoroll {
	
	export class State {
	    running: boolean;
	    forward: boolean;
	    clock: number[];
	    period: number[];
	    event: string;
	    seq: number;
	
	    static createFrom(source: any = {}) {
	        return new State(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.forward = source["forward"];
	        this.clock = source["clock"];
	        this.period = source["period"];
	        this.event = source["event"];
	        this.seq = source["seq"];
	    }
	}

}

export namespace bindings {
	
	export class OverlayForm {
	    enabled: boolean;
	    port: number;
	
	    static createFrom(source: any = {}) {
	        return new OverlayForm(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.enabled = source["enabled"];
	        this.port = source["port"];
	    }
	}
	export class Form {
	    config: config.Config;
	    language: string;
	    overlay: OverlayForm;
	
	    static createFrom(source: any = {}) {
	        return new Form(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.config = this.convertValues(source["config"], config.Config);
	        this.language = source["language"];
	        this.overlay = this.convertValues(source["overlay"], OverlayForm);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class LoadResult {
	    cancelled: boolean;
	    busy: boolean;
	    skipped: string[];
	
	    static createFrom(source: any = {}) {
	        return new LoadResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.cancelled = source["cancelled"];
	        this.busy = source["busy"];
	        this.skipped = source["skipped"];
	    }
	}

}

export namespace config {
	
	export class ArrowConfig {
	    cellCoverage: number;
	    pivot: number;
	    cellAttachPoint: number;
	    isOn: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ArrowConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.cellCoverage = source["cellCoverage"];
	        this.pivot = source["pivot"];
	        this.cellAttachPoint = source["cellAttachPoint"];
	        this.isOn = source["isOn"];
	    }
	}
	export class Color {
	    r: number;
	    g: number;
	    b: number;
	    a: number;
	
	    static createFrom(source: any = {}) {
	        return new Color(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.r = source["r"];
	        this.g = source["g"];
	        this.b = source["b"];
	        this.a = source["a"];
	    }
	}
	export class TextParameters {
	    textColor: Color;
	    fontPath: string;
	
	    static createFrom(source: any = {}) {
	        return new TextParameters(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.textColor = this.convertValues(source["textColor"], Color);
	        this.fontPath = source["fontPath"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Sprite {
	    elementID: string;
	    filePath: string;
	    showElement: boolean;
	    innerColor: Color;
	    outerColor: Color;
	    textParameters: TextParameters;
	
	    static createFrom(source: any = {}) {
	        return new Sprite(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.elementID = source["elementID"];
	        this.filePath = source["filePath"];
	        this.showElement = source["showElement"];
	        this.innerColor = this.convertValues(source["innerColor"], Color);
	        this.outerColor = this.convertValues(source["outerColor"], Color);
	        this.textParameters = this.convertValues(source["textParameters"], TextParameters);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Sound {
	    elementID: string;
	    filePath: string;
	    showElement: boolean;
	    volume: number;
	
	    static createFrom(source: any = {}) {
	        return new Sound(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.elementID = source["elementID"];
	        this.filePath = source["filePath"];
	        this.showElement = source["showElement"];
	        this.volume = source["volume"];
	    }
	}
	export class ContentSize {
	    left: number;
	    right: number;
	    top: number;
	    bottom: number;
	
	    static createFrom(source: any = {}) {
	        return new ContentSize(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.left = source["left"];
	        this.right = source["right"];
	        this.top = source["top"];
	        this.bottom = source["bottom"];
	    }
	}
	export class ImageParameters {
	    preserveAspect: boolean;
	    imageFill: number;
	    filtation: boolean;
	    padding: ContentSize;
	
	    static createFrom(source: any = {}) {
	        return new ImageParameters(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.preserveAspect = source["preserveAspect"];
	        this.imageFill = source["imageFill"];
	        this.filtation = source["filtation"];
	        this.padding = this.convertValues(source["padding"], ContentSize);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Config {
	    cellWidth: number;
	    cellHeight: number;
	    cellGap: number;
	    moveSpeed: number;
	    acceleration: number;
	    evenMoveTimer: number;
	    decceleration: number;
	    allowDuplicates: number;
	    cellMode: number;
	    arrowConfig: ArrowConfig;
	    arrowsPresence: boolean[];
	    imageParameters: ImageParameters;
	    startRotation: number;
	    fieldSize: ContentSize;
	    customSounds: Sound[];
	    customSprites: Sprite[];
	    recentTextName: string;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.cellWidth = source["cellWidth"];
	        this.cellHeight = source["cellHeight"];
	        this.cellGap = source["cellGap"];
	        this.moveSpeed = source["moveSpeed"];
	        this.acceleration = source["acceleration"];
	        this.evenMoveTimer = source["evenMoveTimer"];
	        this.decceleration = source["decceleration"];
	        this.allowDuplicates = source["allowDuplicates"];
	        this.cellMode = source["cellMode"];
	        this.arrowConfig = this.convertValues(source["arrowConfig"], ArrowConfig);
	        this.arrowsPresence = source["arrowsPresence"];
	        this.imageParameters = this.convertValues(source["imageParameters"], ImageParameters);
	        this.startRotation = source["startRotation"];
	        this.fieldSize = this.convertValues(source["fieldSize"], ContentSize);
	        this.customSounds = this.convertValues(source["customSounds"], Sound);
	        this.customSprites = this.convertValues(source["customSprites"], Sprite);
	        this.recentTextName = source["recentTextName"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	

}

export namespace fit {
	
	export class Size {
	    w: number;
	    h: number;
	
	    static createFrom(source: any = {}) {
	        return new Size(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.w = source["w"];
	        this.h = source["h"];
	    }
	}

}

export namespace overlay {
	
	export class Status {
	    state: string;
	    host: string;
	    port: number;
	    url: string;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new Status(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.state = source["state"];
	        this.host = source["host"];
	        this.port = source["port"];
	        this.url = source["url"];
	        this.error = source["error"];
	    }
	}

}

export namespace roulette {
	
	export class Cell {
	    item: number;
	    odd: boolean;
	    open: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Cell(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.item = source["item"];
	        this.odd = source["odd"];
	        this.open = source["open"];
	    }
	}
	export class Entry {
	    id: number;
	    name: string;
	    path: string;
	    width: number;
	    height: number;
	
	    static createFrom(source: any = {}) {
	        return new Entry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.path = source["path"];
	        this.width = source["width"];
	        this.height = source["height"];
	    }
	}
	export class Spin {
	    plan: spin.Plan;
	    startedAt: number;
	    stop: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Spin(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.plan = this.convertValues(source["plan"], spin.Plan);
	        this.startedAt = source["startedAt"];
	        this.stop = source["stop"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Winner {
	    cell: number;
	    item: number;
	
	    static createFrom(source: any = {}) {
	        return new Winner(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.cell = source["cell"];
	        this.item = source["item"];
	    }
	}
	export class Strip {
	    gen: number;
	    offset: number;
	    high: number;
	    touched: number;
	    first: number;
	    cells: Cell[];
	    retained: Entry[];
	
	    static createFrom(source: any = {}) {
	        return new Strip(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.gen = source["gen"];
	        this.offset = source["offset"];
	        this.high = source["high"];
	        this.touched = source["touched"];
	        this.first = source["first"];
	        this.cells = this.convertValues(source["cells"], Cell);
	        this.retained = this.convertValues(source["retained"], Entry);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class State {
	    version: number;
	    at: number;
	    items: Entry[];
	    lastFolder: string;
	    loading: boolean;
	    config: config.Config;
	    field: fit.Size;
	    layout: spin.Layout;
	    strip: Strip;
	    spinning: boolean;
	    spin?: Spin;
	    rolling: boolean;
	    winner?: Winner;
	    autoRoll: autoroll.State;
	
	    static createFrom(source: any = {}) {
	        return new State(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.version = source["version"];
	        this.at = source["at"];
	        this.items = this.convertValues(source["items"], Entry);
	        this.lastFolder = source["lastFolder"];
	        this.loading = source["loading"];
	        this.config = this.convertValues(source["config"], config.Config);
	        this.field = this.convertValues(source["field"], fit.Size);
	        this.layout = this.convertValues(source["layout"], spin.Layout);
	        this.strip = this.convertValues(source["strip"], Strip);
	        this.spinning = source["spinning"];
	        this.spin = this.convertValues(source["spin"], Spin);
	        this.rolling = source["rolling"];
	        this.winner = this.convertValues(source["winner"], Winner);
	        this.autoRoll = this.convertValues(source["autoRoll"], autoroll.State);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

export namespace spin {
	
	export class Layout {
	    cellHeight: number;
	    rawCellHeight: number;
	    gap: number;
	    field: number;
	    count: number;
	
	    static createFrom(source: any = {}) {
	        return new Layout(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.cellHeight = source["cellHeight"];
	        this.rawCellHeight = source["rawCellHeight"];
	        this.gap = source["gap"];
	        this.field = source["field"];
	        this.count = source["count"];
	    }
	}
	export class Segment {
	    phase: number;
	    start: number;
	    duration: number;
	    offset: number;
	    speed: number;
	    accel: number;
	
	    static createFrom(source: any = {}) {
	        return new Segment(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.phase = source["phase"];
	        this.start = source["start"];
	        this.duration = source["duration"];
	        this.offset = source["offset"];
	        this.speed = source["speed"];
	        this.accel = source["accel"];
	    }
	}
	export class State {
	    offset: number;
	    speed: number;
	
	    static createFrom(source: any = {}) {
	        return new State(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.offset = source["offset"];
	        this.speed = source["speed"];
	    }
	}
	export class Plan {
	    start: State;
	    segments: Segment[];
	    winner: number;
	    final: number;
	    duration: number;
	
	    static createFrom(source: any = {}) {
	        return new Plan(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.start = this.convertValues(source["start"], State);
	        this.segments = this.convertValues(source["segments"], Segment);
	        this.winner = source["winner"];
	        this.final = source["final"];
	        this.duration = source["duration"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

