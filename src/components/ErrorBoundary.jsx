import { Component } from 'react'

/**
 * Keeps one broken screen from taking the whole application with it.
 *
 * React unmounts the entire tree when a render throws and nothing catches it.
 * That is not a theoretical risk here: the Code sets screen read an object as
 * if it were a list, threw `list.map is not a function`, and every user of
 * every screen got a blank white page with the navigation gone — no message,
 * nothing to click, no way back except retyping the address.
 *
 * A clerk cannot be left staring at a blank page in the middle of a lease.
 * The navigation stays up, the rest of the system keeps working, and the
 * error is on screen so it gets reported rather than worked around.
 *
 * Keyed on the route in `App.jsx`, so moving to another screen clears it.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // The console is where this gets diagnosed; the UI only has to stay up.
    console.error('Screen failed to render:', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="page">
        <header className="page-head">
          <h1>This screen could not be shown</h1>
          <p className="muted">
            The rest of the system is unaffected — pick another screen from
            the menu, or try this one again.
          </p>
        </header>

        <section className="panel">
          <div className="pad stack">
            <p className="bad">{String(error?.message || error)}</p>
            <p className="muted small">
              Please pass this message on, with what you were doing: it is a
              fault in the screen, not something you did wrong.
            </p>
            <div className="form-actions">
              <button type="button"
                      onClick={() => this.setState({ error: null })}>
                Try again
              </button>
            </div>
          </div>
        </section>
      </div>
    )
  }
}
