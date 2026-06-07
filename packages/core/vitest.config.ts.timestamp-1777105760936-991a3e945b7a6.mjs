// vitest.config.ts
import { defineConfig } from "file:///tmp/pl-virtual/vitest@2.1.9_@types+node@20.19.39_lightningcss@1.32.0/node_modules/vitest/dist/config.js";
var vitest_config_default = defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/index.ts"],
      thresholds: {
        // CLAUDE.md: core domain logic ≥ 90%.
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90
      }
    }
  }
});
export {
  vitest_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZXN0LmNvbmZpZy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiY29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2Rpcm5hbWUgPSBcIi9zZXNzaW9ucy9sb3Zpbmcta2Vlbi1ldWxlci9tbnQvUHJvcGVydHlMZWRnZXIvcGFja2FnZXMvY29yZVwiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9maWxlbmFtZSA9IFwiL3Nlc3Npb25zL2xvdmluZy1rZWVuLWV1bGVyL21udC9Qcm9wZXJ0eUxlZGdlci9wYWNrYWdlcy9jb3JlL3ZpdGVzdC5jb25maWcudHNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL3Nlc3Npb25zL2xvdmluZy1rZWVuLWV1bGVyL21udC9Qcm9wZXJ0eUxlZGdlci9wYWNrYWdlcy9jb3JlL3ZpdGVzdC5jb25maWcudHNcIjtpbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tIFwidml0ZXN0L2NvbmZpZ1wiO1xuXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xuICB0ZXN0OiB7XG4gICAgZW52aXJvbm1lbnQ6IFwibm9kZVwiLFxuICAgIGluY2x1ZGU6IFtcInNyYy8qKi8qLnRlc3QudHNcIl0sXG4gICAgY292ZXJhZ2U6IHtcbiAgICAgIHByb3ZpZGVyOiBcInY4XCIsXG4gICAgICByZXBvcnRlcjogW1widGV4dFwiLCBcImh0bWxcIl0sXG4gICAgICBpbmNsdWRlOiBbXCJzcmMvKiovKi50c1wiXSxcbiAgICAgIGV4Y2x1ZGU6IFtcInNyYy8qKi8qLnRlc3QudHNcIiwgXCJzcmMvKiovaW5kZXgudHNcIl0sXG4gICAgICB0aHJlc2hvbGRzOiB7XG4gICAgICAgIC8vIENMQVVERS5tZDogY29yZSBkb21haW4gbG9naWMgXHUyMjY1IDkwJS5cbiAgICAgICAgbGluZXM6IDkwLFxuICAgICAgICBmdW5jdGlvbnM6IDkwLFxuICAgICAgICBicmFuY2hlczogODUsXG4gICAgICAgIHN0YXRlbWVudHM6IDkwLFxuICAgICAgfSxcbiAgICB9LFxuICB9LFxufSk7XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQTBXLFNBQVMsb0JBQW9CO0FBRXZZLElBQU8sd0JBQVEsYUFBYTtBQUFBLEVBQzFCLE1BQU07QUFBQSxJQUNKLGFBQWE7QUFBQSxJQUNiLFNBQVMsQ0FBQyxrQkFBa0I7QUFBQSxJQUM1QixVQUFVO0FBQUEsTUFDUixVQUFVO0FBQUEsTUFDVixVQUFVLENBQUMsUUFBUSxNQUFNO0FBQUEsTUFDekIsU0FBUyxDQUFDLGFBQWE7QUFBQSxNQUN2QixTQUFTLENBQUMsb0JBQW9CLGlCQUFpQjtBQUFBLE1BQy9DLFlBQVk7QUFBQTtBQUFBLFFBRVYsT0FBTztBQUFBLFFBQ1AsV0FBVztBQUFBLFFBQ1gsVUFBVTtBQUFBLFFBQ1YsWUFBWTtBQUFBLE1BQ2Q7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUNGLENBQUM7IiwKICAibmFtZXMiOiBbXQp9Cg==
