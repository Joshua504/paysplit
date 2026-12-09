// Package migrations embeds the SQL migrations so a single binary can apply
// them. Files are named NNNN_description.sql and run in filename order.
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
