import React from "react";

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactElement },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error: error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    this.logErrorToServices(error, info.componentStack);
  }

  // A fake logging service.
  logErrorToServices = console.log;

  render() {
    if (this.state.error) {
      const { type } = this.props.children;
      return (
        <div>
          <p style={{ color: "red" }}>
            An error occurred while rendering component: "
            {typeof type === "string" ? type : type.name}"
          </p>
          <pre style={{ color: "red" }}>{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export { ErrorBoundary };
