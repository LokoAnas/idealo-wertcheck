FileChip is a fully rounded chip showing one uploaded file and whether it can be used.

**Consumer provides:** `name`, `status` (`ok` | `reading` | `error`), optional `message`, optional `onRemove`.

Status is carried by icon and words, never colour alone: a check for ok, a pulsing dot for reading, an alert icon plus the reason for error ("Videos aren't supported").
