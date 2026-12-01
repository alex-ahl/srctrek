// The Neovim plugin's files are imported as text (`with { type: "text" }`), so the compiled binary
// embeds them.
declare module "*.lua" {
  const text: string
  export default text
}
