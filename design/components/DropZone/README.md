DropZone accepts photos, a lease PDF or a listing screenshot by drag and drop, a file picker, and (on phones only) the camera.

**Consumer provides:** `onChoose`, `onCamera`, `onFiles(FileList)`.

Dashed 2px `field-border` edge on `surface`, 6px radius. While a file is dragged over it the border turns solid ink and the fill becomes `yellow-wash`. Accepted: JPG, PNG, HEIC, PDF, DOCX, up to 25 files. Videos are rejected with a FileChip message, not silently.
