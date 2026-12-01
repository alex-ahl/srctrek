import { expect, test } from "bun:test"
import { neovimArgs } from "../../src/editors/neovim"

const useServe =
  'lua vim.g.srctrek = vim.tbl_deep_extend("force", vim.g.srctrek or {}, { cmd = { "/bin/trek", "serve" } })'

test("starts the trek by name, loading trek's plugin after the user's config", () => {
  expect(neovimArgs("pay", "/cache/nvim/0123abcd", ["/bin/trek", "serve"])).toEqual([
    "nvim",
    "-c",
    "set rtp^=/cache/nvim/0123abcd",
    "-c",
    "runtime! plugin/srctrek.lua",
    "-c",
    useServe,
    "-c",
    "Trek pay",
  ])
})
