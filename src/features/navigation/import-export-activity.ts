let importActive = false;
let exportActive = false;
export function setImportActive(active: boolean): void {
	importActive = active;
}
export function setExportActive(active: boolean): void {
	exportActive = active;
}
export function isImportActive(): boolean {
	return importActive;
}
export function isExportActive(): boolean {
	return exportActive;
}
