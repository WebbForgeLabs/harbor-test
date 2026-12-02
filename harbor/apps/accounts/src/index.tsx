// why: shared React must initialize before any shared import runs, so the entry only defers to bootstrap.
import("./bootstrap")

export {}
